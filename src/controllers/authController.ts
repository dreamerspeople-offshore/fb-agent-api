import { Request, Response } from 'express';
import { z } from 'zod';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import prisma from '../config/db.js';
import logger from '../config/logger.js';

// Native Password hashing utility (SHA256 based)
function hashPassword(password: string): string {
  return crypto.createHash('sha256').update(password).digest('hex');
}

const signUpSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

/**
 * Register a new backend Administrator User.
 */
export const signUp = async (req: Request, res: Response) => {
  try {
    const { email, password } = signUpSchema.parse(req.body);

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return res.status(400).json({ error: 'User already exists with this email' });
    }

    const hashedPassword = hashPassword(password);
    const apiKey = crypto.randomBytes(32).toString('hex');

    const user = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        apiKey,
      },
    });

    const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET!, { expiresIn: '7d' });

    logger.info(`User registered successfully: ${email}`);

    res.status(201).json({
      message: 'User registered successfully',
      token,
      apiKey,
      user: { id: user.id, email: user.email },
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.errors });
    }
    logger.error(`SignUp Error: ${error.message}`);
    res.status(500).json({ error: 'Registration failed' });
  }
};

/**
 * Authenticate Administrator and issue JWT.
 */
export const login = async (req: Request, res: Response) => {
  try {
    const { email, password } = loginSchema.parse(req.body);

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const hashedPassword = hashPassword(password);
    if (user.password !== hashedPassword) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET!, { expiresIn: '7d' });

    logger.info(`User logged in successfully: ${email}`);

    res.json({
      token,
      apiKey: user.apiKey,
      user: { id: user.id, email: user.email },
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.errors });
    }
    logger.error(`Login Error: ${error.message}`);
    res.status(500).json({ error: 'Login failed' });
  }
};

/**
 * Retrieve User API key.
 */
export const getApiKey = async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: (req as any).user.id },
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ apiKey: user.apiKey });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to retrieve API key' });
  }
};

/**
 * Regenerate and rotate User API key.
 */
export const regenerateApiKey = async (req: Request, res: Response) => {
  try {
    const newApiKey = crypto.randomBytes(32).toString('hex');
    const user = await prisma.user.update({
      where: { id: (req as any).user.id },
      data: { apiKey: newApiKey },
    });

    logger.info(`API Key rotated successfully for user: ${user.email}`);

    res.json({
      message: 'API Key regenerated successfully',
      apiKey: newApiKey,
    });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to regenerate API key' });
  }
};
