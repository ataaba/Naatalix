import { Router } from 'express';
import { register, login, verifyTwoFactor, logout, forgotPassword, resetPassword, changePassword } from '../controllers/authController';
import { authLimiter } from '../middlewares/rateLimitMiddleware';
import { protect } from '../middlewares/authMiddleware';

const router = Router();

/**
 * @openapi
 * /auth/register:
 *   post:
 *     tags: [Auth]
 *     summary: Inscription d'un utilisateur ModèlePro (client ou artisan)
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [nom, prenom, telephone, password, role]
 *             properties:
 *               nom: { type: string }
 *               prenom: { type: string }
 *               telephone: { type: string, example: '771234567' }
 *               password: { type: string, format: password }
 *               role: { type: string, enum: [client, artisan] }
 *               email: { type: string, format: email }
 *     responses:
 *       201:
 *         description: Utilisateur créé, JWT retourné
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/LoginResponse' }
 *       400:
 *         description: Données invalides ou téléphone déjà utilisé
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.post('/register', authLimiter, register);

/**
 * @openapi
 * /auth/login:
 *   post:
 *     tags: [Auth]
 *     summary: Connexion d'un utilisateur ModèlePro
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/LoginRequest' }
 *     responses:
 *       200:
 *         description: Connexion réussie — JWT + profil utilisateur
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/LoginResponse' }
 *       206:
 *         description: 2FA requise — un code TOTP doit être envoyé via POST /auth/2fa/verify
 *       401:
 *         description: Identifiants incorrects
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.post('/login', authLimiter, login);

/**
 * @openapi
 * /auth/2fa/verify:
 *   post:
 *     tags: [Auth]
 *     summary: Vérification TOTP (2ème étape pour le personnel ATAABA)
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId, token]
 *             properties:
 *               userId: { type: integer }
 *               token: { type: string, example: '123456', description: 'Code TOTP 6 chiffres' }
 *     responses:
 *       200:
 *         description: 2FA validée — JWT retourné
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/LoginResponse' }
 *       401:
 *         description: Code invalide ou expiré
 */
router.post('/2fa/verify', authLimiter, verifyTwoFactor);
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/reset-password', authLimiter, resetPassword);

/**
 * @openapi
 * /auth/logout:
 *   post:
 *     tags: [Auth]
 *     summary: Déconnexion serveur — invalide tous les JWT existants
 *     responses:
 *       200:
 *         description: Déconnexion réussie
 */
router.post('/logout', protect, logout);
router.post('/change-password', protect, changePassword);

export default router;