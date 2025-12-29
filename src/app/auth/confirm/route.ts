import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const token = requestUrl.searchParams.get('token');

  if (!token) {
    const url = new URL('/', requestUrl.origin);
    url.searchParams.set('error', 'invalid_token');
    return NextResponse.redirect(url);
  }

  try {
    // Find profile with this confirmation token
    const profile = await prisma.profile.findUnique({
      where: { confirmationToken: token },
    });

    if (!profile) {
      const url = new URL('/', requestUrl.origin);
      url.searchParams.set('error', 'invalid_token');
      return NextResponse.redirect(url);
    }

    // Mark email as confirmed
    await prisma.profile.update({
      where: { id: profile.id },
      data: {
        emailConfirmed: true,
        confirmationToken: null, // Clear token after use
      },
    });

    // Check if user has an active session
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    // Redirect based on session status
    // Since this is a single-page app, always redirect to home and let client handle routing
    const url = new URL('/', requestUrl.origin);
    url.searchParams.set('confirmed', 'true');
    
    if (user && user.id === profile.id) {
      // User is signed in, check if onboarded
      const updatedProfile = await prisma.profile.findUnique({
        where: { id: profile.id },
        select: { onboarded: true },
      });
      
      if (updatedProfile?.onboarded) {
        // Already onboarded, go to dashboard
        url.pathname = '/dashboard';
        url.searchParams.delete('confirmed');
      } else {
        // Not onboarded, go to onboarding
        url.pathname = '/onboarding';
        url.searchParams.delete('confirmed');
      }
    } else {
      // Not signed in, redirect to login
      url.pathname = '/login';
      url.searchParams.set('confirmed', 'true');
      url.searchParams.set('signin', 'required');
    }
    
    return NextResponse.redirect(url);
  } catch (error) {
    console.error('Error confirming email:', error);
    const url = new URL('/', requestUrl.origin);
    url.searchParams.set('error', 'confirmation_failed');
    return NextResponse.redirect(url);
  }
}

