import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';

export async function PATCH(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (!user || authError) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const body = await request.json();
    const { name, gender, attachment, commStyle } = body as {
      name?: string;
      gender?: 'Male' | 'Female';
      attachment?: string;
      commStyle?: string;
    };

    // Build update object with only provided fields
    const updateData: {
      name?: string | null;
      gender?: string | null;
      attachment?: string | null;
      commStyle?: string | null;
    } = {};

    if (name !== undefined) {
      updateData.name = name.trim() || null;
    }
    if (gender !== undefined) {
      updateData.gender = gender || null;
    }
    if (attachment !== undefined) {
      updateData.attachment = attachment || null;
    }
    if (commStyle !== undefined) {
      updateData.commStyle = commStyle || null;
    }

    const profile = await prisma.profile.update({
      where: { id: user.id },
      data: updateData,
      select: {
        id: true,
        email: true,
        name: true,
        attachment: true,
        commStyle: true,
      },
    });

    return NextResponse.json({ success: true, profile });
  } catch (error: any) {
    console.error('Error updating profile:', error);
    return NextResponse.json(
      { error: 'Failed to update profile' },
      { status: 500 }
    );
  }
}

