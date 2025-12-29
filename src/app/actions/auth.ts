'use server';

import { createClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { sendConfirmationEmail, generateConfirmationToken } from '@/lib/email';

export async function signUp(email: string, password: string) {
  const supabase = await createClient();

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
  });

  if (error) {
    return { error: error.message };
  }

  if (data.user) {
    // Profile should be created by Supabase trigger, but we need to ensure
    // it has a confirmation token and send the confirmation email
    try {
      const confirmationToken = generateConfirmationToken();
      
      // Upsert profile to ensure it exists with confirmation token
      await prisma.profile.upsert({
        where: { id: data.user.id },
        create: {
          id: data.user.id,
          email: data.user.email!,
          onboarded: false,
          emailConfirmed: false,
          confirmationToken,
        },
        update: {
          confirmationToken,
          emailConfirmed: false, // Reset if updating
        },
      });

      // Send confirmation email to Ethereal inbox
      await sendConfirmationEmail(
        data.user.email!,
        confirmationToken,
        data.user.id
      );
    } catch (dbError) {
      console.error('Error setting up confirmation:', dbError);
      // Don't fail signup if this fails - user is already created
    }
  }

  revalidatePath('/', 'layout');
  
  // Always require email confirmation - return this even if session exists
  return { 
    success: true, 
    needsEmailConfirmation: true, // Always require confirmation
    email: data.user?.email 
  };
}

export async function signIn(email: string, password: string) {
  const supabase = await createClient();

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    return { error: error.message };
  }

  // Check if email is confirmed (using our custom confirmation)
  if (data.user) {
    const profile = await prisma.profile.findUnique({
      where: { id: data.user.id },
      select: { emailConfirmed: true },
    });

    if (!profile?.emailConfirmed) {
      return { 
        error: 'Please confirm your email before signing in. Check your email (or Ethereal inbox) for the confirmation link.',
        needsEmailConfirmation: true,
        email: data.user.email 
      };
    }
  }

  revalidatePath('/', 'layout');
  return { success: true };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath('/', 'layout');
  redirect('/login');
}

export async function resetPassword(email: string) {
  const supabase = await createClient();

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'}/auth/reset-password`,
  });

  if (error) {
    return { error: error.message };
  }

  return { success: true };
}

export async function checkEmailConfirmation(email?: string) {
  const supabase = await createClient();
  
  // Refresh the session to get the latest user data
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  
  let userEmail = email;
  let userId: string | null = null;

  if (session?.user) {
    // We have a session, use the authenticated user
    userId = session.user.id;
    userEmail = session.user.email || email;
  } else {
    // No session, try to get user directly
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (user) {
      userId = user.id;
      userEmail = user.email || email;
    } else if (email) {
      // No session and no user, but we have email - check by email
      const profile = await prisma.profile.findUnique({
        where: { email },
        select: { id: true, emailConfirmed: true },
      });

      if (profile) {
        userId = profile.id;
        if (profile.emailConfirmed) {
          return { 
            confirmed: true, 
            email,
            needsSignIn: true // User confirmed but needs to sign in
          };
        } else {
          return { 
            confirmed: false, 
            error: 'Email not confirmed yet. Please check your email (or Ethereal inbox) and click the confirmation link.' 
          };
        }
      } else {
        return { 
          confirmed: false, 
          error: 'Account not found. Please sign up first.' 
        };
      }
    } else {
      return { 
        confirmed: false, 
        error: 'Not authenticated. Please sign in after confirming your email, or provide your email address.' 
      };
    }
  }

  // Check our custom email confirmation in Profile table
  if (userId) {
    const profile = await prisma.profile.findUnique({
      where: { id: userId },
      select: { emailConfirmed: true },
    });

    if (profile?.emailConfirmed) {
      revalidatePath('/', 'layout');
      return { 
        confirmed: true, 
        email: userEmail || undefined,
        needsSignIn: !session // Needs sign in if no session
      };
    }
  }

  return { 
    confirmed: false, 
    error: 'Email not confirmed yet. Please check your email (or Ethereal inbox) and click the confirmation link.' 
  };
}

export async function completeOnboarding() {
  const supabase = await createClient();
  
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: 'Not authenticated' };
  }

  // Check if email is confirmed (using our custom confirmation)
  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: { emailConfirmed: true },
  });

  if (!profile?.emailConfirmed) {
    return { error: 'Please confirm your email before completing onboarding' };
  }

  try {
    await prisma.profile.update({
      where: { id: user.id },
      data: { onboarded: true },
    });

    revalidatePath('/', 'layout');
    return { success: true };
  } catch (error: any) {
    console.error('Error completing onboarding:', error);
    return { error: 'Failed to complete onboarding' };
  }
}

