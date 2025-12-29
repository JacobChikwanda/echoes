import { createClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';

export async function getUserProfile() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return null;
    }

    const profile = await prisma.profile.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        email: true,
        onboarded: true,
        name: true,
      },
    });

    return profile;
  } catch (error) {
    console.error('Error fetching user profile:', error);
    return null;
  }
}

