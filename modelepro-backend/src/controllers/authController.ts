import { Request, Response } from 'express';
import { Op } from 'sequelize';
import crypto from 'crypto';
import { User } from '../models/User';
import { Company } from '../models/Company';
import { Client } from '../models/Client';
import { Artisan } from '../models/Artisan';
import { Pack } from '../models/Pack';
import { AuthenticatedRequest } from '../middlewares/authMiddleware';
import { hashPassword, comparePassword, generateToken, generateTwoFactorPendingToken, verifyTwoFactorPendingToken } from '../utils/auth';
import { verifyTwoFactorCode } from '../services/twoFactorService';
import { sendEmailOtp, verifyEmailOtp } from '../services/emailOtpService';
import { isSmtpConfigured, sendEmail } from '../services/emailService';

// En dev/test sans SMTP configuré, le code OTP est journalisé en console (emailService.ts) mais
// aussi renvoyé ici dans la réponse (`devCode`) pour rester testable sans service SMTP réel —
// jamais en production, y compris si SMTP est mal configuré par erreur.
const devCodeIfApplicable = (code: string): { devCode?: string } =>
  process.env.NODE_ENV === 'test' || (process.env.NODE_ENV !== 'production' && !isSmtpConfigured())
    ? { devCode: code } : {};

const userLoginPayload = (user: User) => ({
  id: user.id,
  nom: user.nom,
  prenom: user.prenom,
  telephone: user.telephone,
  role: user.role,
  photoUrl: user.photoUrl || null,
  companyId: user.companyId || null,
  companyRole: user.companyRole || null,
  platformRole: user.platformRole || null,
  hasSeenOnboarding: user.hasSeenOnboarding ?? false,
  twoFactorEnabled: user.twoFactorEnabled ?? false,
  twoFactorMethod: user.twoFactorMethod || null,
});

// 1. INSCRIPTION (MÉTHODE POST)
export const register = async (req: Request, res: Response): Promise<void> => {
  try {
    const { nom, prenom, telephone, email, password, role, localisation, métier, atelier, description, horaires, zone } = req.body;

    // Seuls client et artisan peuvent s'inscrire publiquement. Sans ce contrôle en amont, un rôle
    // privilégié (admin, ataaba_staff...) passé dans le corps était créé en base avant le rejet.
    if (role !== 'client' && role !== 'artisan') {
      res.status(400).json({ error: 'Rôle invalide lors de l\'inscription.' });
      return;
    }

    // Vérifier si le numéro de téléphone (identifiant unique de connexion) existe déjà
    const userExists = await User.findOne({ where: { telephone } });
    if (userExists) {
      res.status(400).json({ error: 'Ce numéro de téléphone est déjà utilisé.' });
      return;
    }

    // Chiffrer le mot de passe
    const hashedPassword = await hashPassword(password);

    // Créer l'utilisateur de base
    const newUser = await User.create({
      nom,
      prenom,
      telephone,
      email,
      password: hashedPassword,
      role,
      statut: 'actif'
    });

    // Créer le profil spécifique selon le rôle sélectionné
    if (role === 'client') {
      await Client.create({ userId: newUser.id, localisation: localisation || null });

      // Générer le jeton JWT pour connecter directement le client après inscription
      const token = generateToken(newUser.id, newUser.role, newUser.sessionVersion);

      res.status(201).json({
        message: 'Compte client créé avec succès !',
        token,
        user: {
          id: newUser.id,
          nom: newUser.nom,
          prenom: newUser.prenom,
          telephone: newUser.telephone,
          role: newUser.role,
          photoUrl: newUser.photoUrl || null,
        }
      });
      return;
    } else if (role === 'artisan') {
      if (!métier || !atelier || !localisation) {
        res.status(400).json({ error: "Le métier, l'atelier et la localisation sont obligatoires pour un artisan." });
        return;
      }

      const packEssentiel = await Pack.findOne({ where: { code: 'essentiel' } });

      await Artisan.create({
        userId: newUser.id,
        métier,
        atelier,
        description,
        localisation,
        horaires: horaires || null,
        zone: zone || null,
        packId: packEssentiel ? packEssentiel.id : null,
      });

      res.status(201).json({
        message: 'Compte artisan créé avec succès et en attente de validation.',
        user: {
          id: newUser.id,
          nom: newUser.nom,
          prenom: newUser.prenom,
          telephone: newUser.telephone,
          role: newUser.role
        }
      });
      return;
    }

    res.status(400).json({ error: 'Rôle invalide lors de l\'inscription.' });
  } catch (error) {
    console.error('Erreur lors de l\'inscription :', error);
    res.status(500).json({ error: 'Une erreur est survenue lors de l\'inscription.' });
  }
};

// Indicatifs CEDEAO triés du plus long au plus court pour éviter les faux positifs
const CEDEAO_DIAL_CODES = ['245', '238', '232', '231', '234', '233', '228', '229', '227', '226', '225', '224', '223', '222', '221', '220'];

const cleanPhone = (p: string) => {
  const digits = p.replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length >= 9) return digits.slice(1);
  for (const code of CEDEAO_DIAL_CODES) {
    if (digits.startsWith(code) && digits.length > code.length + 5) {
      return digits.slice(code.length);
    }
  }
  return digits;
};

// 2. CONNEXION (MÉTHODE POST)
export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const { telephone, email, password } = req.body;
    const identifier = (telephone || email || '').trim();

    if (!identifier) {
      res.status(400).json({ error: 'Veuillez saisir votre numéro de téléphone ou email.' });
      return;
    }

    const phoneNormalized = cleanPhone(identifier);

    // Chercher l'utilisateur par son numéro de téléphone (avec ou sans indicatif) OU par son email
    const user = await User.findOne({
      where: {
        [Op.or]: [
          { telephone: identifier },
          { telephone: phoneNormalized },
          { telephone: `0${phoneNormalized}` },
          ...CEDEAO_DIAL_CODES.map((code) => ({ telephone: `+${code}${phoneNormalized}` })),
          { email: identifier }
        ]
      }
    });
    if (!user) {
      res.status(404).json({ error: 'Aucun compte trouvé avec ce numéro de téléphone ou email.' });
      return;
    }

    // Vérifier si le compte n'est pas suspendu par l'administrateur
    if (user.statut === 'suspendu') {
      res.status(403).json({ error: 'Votre compte a été suspendu par l\'administrateur.' });
      return;
    }

    // Pour les membres d'une entreprise, vérifier que l'entreprise elle-même n'est pas suspendue
    if (user.role === 'entreprise' && user.companyId) {
      const company = await Company.findByPk(user.companyId, { attributes: ['statut'] });
      if (company?.statut === 'suspendu') {
        res.status(403).json({ error: 'Votre compte a été suspendu. Veuillez contacter le support ATAABA pour plus d\'informations.' });
        return;
      }
    }

    // Si c'est un artisan, vérifier le statut de validation du profil artisan
    if (user.role === 'artisan') {
      const artisanProfile = await Artisan.findOne({ where: { userId: user.id } });
      if (!artisanProfile) {
        res.status(403).json({ error: 'Profil artisan introuvable. Contactez le support.' });
        return;
      }

      if (artisanProfile.statutValidation !== 'valide') {
        res.status(403).json({ error: 'Votre profil artisan est en attente de validation.' });
        return;
      }
    }

    // Valider le mot de passe
    const isMatch = await comparePassword(password, user.password);
    if (!isMatch) {
      res.status(400).json({ error: 'Mot de passe incorrect.' });
      return;
    }

    // 2FA activée (Phase 5, cahier des charges §14) : pas de jeton normal tant que le second
    // facteur n'est pas vérifié — voir verifyTwoFactor() ci-dessous. Deux méthodes possibles
    // (twoFactorMethod) : 'totp' (personnel ATAABA, code généré par une application) ou 'email'
    // (comptes Naatalix, code envoyé par e-mail à chaque connexion).
    if (user.twoFactorEnabled && user.twoFactorMethod) {
      const tempToken = generateTwoFactorPendingToken(user.id);
      if (user.twoFactorMethod === 'email') {
        let otpEmail: string | undefined = user.email ?? undefined;
        if (user.role === 'entreprise' && user.companyId) {
          const company = await Company.findByPk(user.companyId, { attributes: ['email'] });
          if (company?.email) otpEmail = company.email;
        }
        const code = await sendEmailOtp(user, otpEmail);
        res.status(200).json({ requiresTwoFactor: true, method: 'email', tempToken, ...devCodeIfApplicable(code) });
        return;
      }
      res.status(200).json({ requiresTwoFactor: true, method: 'totp', tempToken });
      return;
    }

    // Générer le jeton JWT (les comptes Naatalix embarquent en plus companyId/companyRole)
    const token = generateToken(
      user.id,
      user.role,
      user.sessionVersion,
      user.role === 'entreprise'
        ? { companyId: user.companyId, companyRole: user.companyRole }
        : user.role === 'ataaba_staff'
          ? { platformRole: user.platformRole }
          : undefined
    );

    res.status(200).json({
      message: 'Connexion réussie !',
      token,
      user: userLoginPayload(user),
    });
  } catch (error) {
    console.error('Erreur lors de la connexion :', error);
    res.status(500).json({ error: 'Une erreur est survenue lors de la connexion.' });
  }
};

// POST /api/v1/auth/2fa/verify — public (le tempToken fait office d'identification, comme un mot
// de passe à usage unique). Échange le jeton temporaire émis par login() contre le vrai jeton
// d'accès une fois le second facteur vérifié (TOTP ou code e-mail selon twoFactorMethod).
export const verifyTwoFactor = async (req: Request, res: Response): Promise<void> => {
  try {
    const { tempToken, code } = req.body;
    if (!tempToken || !code) {
      res.status(400).json({ error: 'tempToken et code sont requis.' });
      return;
    }

    const userId = verifyTwoFactorPendingToken(tempToken);
    if (!userId) {
      res.status(401).json({ error: 'Jeton temporaire invalide ou expiré. Reconnectez-vous.' });
      return;
    }

    const user = await User.findByPk(userId);
    if (!user || !user.twoFactorEnabled || !user.twoFactorMethod) {
      res.status(401).json({ error: 'Vérification à deux facteurs indisponible pour ce compte.' });
      return;
    }
    if (user.statut !== 'actif') {
      res.status(403).json({ error: 'Votre compte a été suspendu par l\'administrateur.' });
      return;
    }

    const isValid = user.twoFactorMethod === 'totp'
      ? Boolean(user.twoFactorSecret) && verifyTwoFactorCode(user.twoFactorSecret!, String(code))
      : await verifyEmailOtp(user, String(code));
    if (!isValid) {
      res.status(401).json({ error: 'Code de vérification incorrect ou expiré.' });
      return;
    }

    const token = generateToken(
      user.id,
      user.role,
      user.sessionVersion,
      user.role === 'entreprise'
        ? { companyId: user.companyId, companyRole: user.companyRole }
        : user.role === 'ataaba_staff'
          ? { platformRole: user.platformRole }
          : undefined
    );
    res.status(200).json({
      message: 'Connexion réussie !',
      token,
      user: userLoginPayload(user),
    });
  } catch (error) {
    console.error('Erreur lors de la vérification 2FA :', error);
    res.status(500).json({ error: 'Une erreur est survenue lors de la vérification.' });
  }
};

// POST /api/v1/auth/forgot-password — public. Envoie un lien de réinitialisation à l'email.
export const forgotPassword = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email } = req.body;
    if (!email) {
      res.status(400).json({ error: 'L\'adresse email est requise.' });
      return;
    }

    const user = await User.findOne({ where: { email } });

    // Toujours répondre 200 même si l'email n'existe pas (sécurité : pas d'énumération)
    if (!user || !user.email) {
      res.status(200).json({ message: 'Si un compte existe avec cet email, vous recevrez un lien de réinitialisation.' });
      return;
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

    user.passwordResetToken = hashedToken;
    user.passwordResetExpiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 heure
    await user.save();

    const appUrl = process.env.APP_URL || 'http://localhost:3000';
    const resetUrl = `${appUrl}/reset-password?token=${rawToken}`;

    await sendEmail(
      user.email,
      'Réinitialisation de votre mot de passe Naatalix',
      `Bonjour ${user.prenom},\n\nCliquez sur ce lien pour réinitialiser votre mot de passe (valable 1 heure) :\n${resetUrl}\n\nSi vous n'avez pas demandé cette réinitialisation, ignorez cet email.\n\nL'équipe Naatalix`,
      `<p>Bonjour <strong>${user.prenom}</strong>,</p>
       <p>Cliquez sur le bouton ci-dessous pour réinitialiser votre mot de passe (lien valable <strong>1 heure</strong>) :</p>
       <p><a href="${resetUrl}" style="display:inline-block;padding:12px 24px;background:#0d9488;color:#fff;border-radius:8px;text-decoration:none;font-weight:700;">Réinitialiser mon mot de passe</a></p>
       <p>Ou copiez ce lien dans votre navigateur :<br/><small>${resetUrl}</small></p>
       <p>Si vous n'avez pas demandé cette réinitialisation, ignorez cet email.</p>
       <p>L'équipe Naatalix</p>`,
    );

    if (process.env.NODE_ENV !== 'production' && !isSmtpConfigured()) {
      console.log(`[Reset Password — dev] Token : ${rawToken}`);
      res.status(200).json({ message: 'Lien envoyé.', devToken: rawToken });
      return;
    }

    res.status(200).json({ message: 'Si un compte existe avec cet email, vous recevrez un lien de réinitialisation.' });
  } catch (error) {
    console.error('Erreur forgot-password :', error);
    res.status(500).json({ error: 'Une erreur est survenue.' });
  }
};

// POST /api/v1/auth/reset-password — public. Réinitialise le mot de passe avec le token.
export const resetPassword = async (req: Request, res: Response): Promise<void> => {
  try {
    const { token, password } = req.body;
    if (!token || !password) {
      res.status(400).json({ error: 'Token et nouveau mot de passe sont requis.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Le mot de passe doit contenir au moins 6 caractères.' });
      return;
    }

    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
    const user = await User.findOne({
      where: {
        passwordResetToken: hashedToken,
        passwordResetExpiresAt: { [Op.gt]: new Date() },
      },
    });

    if (!user) {
      res.status(400).json({ error: 'Lien invalide ou expiré. Faites une nouvelle demande.' });
      return;
    }

    user.password = await hashPassword(password);
    user.passwordResetToken = null;
    user.passwordResetExpiresAt = null;
    user.sessionVersion += 1; // invalide tous les anciens tokens
    await user.save();

    res.status(200).json({ message: 'Mot de passe réinitialisé avec succès. Vous pouvez vous connecter.' });
  } catch (error) {
    console.error('Erreur reset-password :', error);
    res.status(500).json({ error: 'Une erreur est survenue.' });
  }
};

// POST /api/v1/auth/logout — protect requis. Déconnexion serveur (Phase 5) : incrémente
// `sessionVersion`, ce qui invalide immédiatement TOUS les jetons émis avant cet appel, sur tous
// les appareils (pas de session par appareil trackée) — authMiddleware.protect compare ce compteur
// à chaque requête. Une reconnexion normale (login) émet un nouveau jeton avec la valeur à jour.
export const logout = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const user = await User.findByPk(req.user!.id);
    if (!user) { res.status(404).json({ error: 'Utilisateur introuvable.' }); return; }

    user.sessionVersion += 1;
    await user.save();

    res.status(200).json({ message: 'Déconnexion réussie.' });
  } catch (error) {
    console.error('Erreur lors de la déconnexion :', error);
    res.status(500).json({ error: 'Une erreur est survenue lors de la déconnexion.' });
  }
};

export const changePassword = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      res.status(400).json({ error: 'Mot de passe actuel et nouveau mot de passe requis.' }); return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 6 caractères.' }); return;
    }

    const user = await User.findByPk(req.user!.id);
    if (!user) { res.status(404).json({ error: 'Utilisateur introuvable.' }); return; }

    const valid = await comparePassword(currentPassword, user.password);
    if (!valid) { res.status(422).json({ error: 'Mot de passe actuel incorrect.' }); return; }

    user.password = await hashPassword(newPassword);
    user.sessionVersion += 1;
    await user.save();

    res.status(200).json({ message: 'Mot de passe mis à jour avec succès.' });
  } catch (error) {
    console.error('Erreur changePassword :', error);
    res.status(500).json({ error: 'Une erreur est survenue.' });
  }
};