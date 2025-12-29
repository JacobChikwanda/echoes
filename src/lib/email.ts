import nodemailer from 'nodemailer';
import { randomBytes } from 'crypto';

const transporter = nodemailer.createTransport({
  host: 'smtp.ethereal.email',
  port: 587,
  auth: {
    user: 'dwight.kshlerin@ethereal.email',
    pass: 'bGUjknxJfyqSpU2juC',
  },
});

export function generateConfirmationToken(): string {
  return randomBytes(32).toString('hex');
}

export async function sendConfirmationEmail(
  email: string,
  confirmationToken: string,
  userId: string
) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const confirmationUrl = `${siteUrl}/auth/confirm?token=${confirmationToken}`;

  try {
    const info = await transporter.sendMail({
      from: '"Echoes" <dwight.kshlerin@ethereal.email>',
      to: 'dwight.kshlerin@ethereal.email', // Always send to shared inbox
      subject: `Confirm Echoes Account - ${email}`,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2 style="color: #38BDF8; margin-bottom: 16px;">Welcome to Echoes!</h2>
          <p style="color: #333; margin-bottom: 16px;">
            A new account was created with email: <strong>${email}</strong>
          </p>
          <p style="color: #333; margin-bottom: 24px;">
            Click the button below to confirm this account:
          </p>
          <div style="text-align: center; margin: 32px 0;">
            <a href="${confirmationUrl}" style="display: inline-block; padding: 14px 28px; background-color: #38BDF8; color: white; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 16px;">
              Confirm Email Address
            </a>
          </div>
          <p style="color: #666; font-size: 14px; margin-top: 24px;">
            Or copy and paste this link into your browser:<br>
            <a href="${confirmationUrl}" style="color: #38BDF8; word-break: break-all;">${confirmationUrl}</a>
          </p>
          <div style="background-color: #f5f5f5; padding: 16px; border-radius: 8px; margin-top: 24px;">
            <p style="color: #666; font-size: 12px; margin: 0;">
              <strong>User ID:</strong> ${userId}<br>
              <strong>Token:</strong> ${confirmationToken.substring(0, 16)}...
            </p>
          </div>
        </div>
      `,
      text: `Welcome to Echoes!\n\nA new account was created with email: ${email}\n\nConfirm your account by visiting: ${confirmationUrl}\n\nUser ID: ${userId}`,
    });

    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('Error sending email:', error);
    return { success: false, error: 'Failed to send email' };
  }
}

