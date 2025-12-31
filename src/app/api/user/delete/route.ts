import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';

export async function DELETE(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Delete all related data (cascade should handle most, but let's be explicit)
    await prisma.message.deleteMany({
      where: {
        targetPersona: {
          userId: user.id,
        },
      },
    });

    await prisma.targetPersona.deleteMany({
      where: {
        userId: user.id,
      },
    });

    await prisma.share.deleteMany({
      where: {
        userId: user.id,
      },
    });

    // Delete the profile
    await prisma.profile.delete({
      where: {
        id: user.id,
      },
    });

    // Delete the auth user
    const { error: deleteError } = await supabase.auth.admin.deleteUser(user.id);

    if (deleteError) {
      console.error('Error deleting auth user:', deleteError);
      return NextResponse.json(
        { error: 'Failed to delete user account' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting account:', error);
    return NextResponse.json(
      { error: 'Failed to delete account' },
      { status: 500 }
    );
  }
}

