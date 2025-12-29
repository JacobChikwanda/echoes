import { createClient } from '@/lib/supabase/server';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const supabase = await createClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.error('Error exchanging code for session:', error);
      // Redirect to home with error
      const url = new URL('/', requestUrl.origin);
      url.searchParams.set('error', 'confirmation_failed');
      return NextResponse.redirect(url);
    }
  }

  // Redirect to home - the user should now have a session
  return NextResponse.redirect(new URL('/', requestUrl.origin));
}

