import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';

export async function POST(request: NextRequest) {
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
    const { name, gender, relationshipType, goal, context, userIdentityMapping } = body as {
      name: string;
      gender?: 'Male' | 'Female';
      relationshipType: 'Friend' | 'Date' | 'Boss';
      goal?: string;
      context?: string;
      userIdentityMapping?: Record<string, string>; // { "Jacob": "user", "Royce": "target" }
    };

    if (!name || !relationshipType) {
      return NextResponse.json(
        { error: 'Name and relationship type are required' },
        { status: 400 }
      );
    }

    const trimmedName = name.trim();
    
    // Check if persona already exists with case-insensitive match
    // We need to find the exact name (case-sensitive) for the unique constraint
    const existingPersona = await prisma.targetPersona.findFirst({
      where: {
        userId: user.id,
        name: {
          equals: trimmedName,
          mode: 'insensitive', // Case-insensitive match
        },
      },
    });

    // Use the exact name from existing persona if found, otherwise use trimmed name
    const nameForUpsert = existingPersona?.name || trimmedName;

    // Use Prisma's native upsert with composite unique constraint
    const persona = await prisma.targetPersona.upsert({
      where: {
        userId_name: {
          userId: user.id,
          name: nameForUpsert,
        },
      },
      update: {
        gender: gender || undefined,
        relationshipType,
        goal: goal || undefined,
        context: context || undefined,
        userIdentityMapping: userIdentityMapping ? JSON.parse(JSON.stringify(userIdentityMapping)) : undefined,
        updatedAt: new Date(),
      },
      create: {
        userId: user.id,
        name: trimmedName,
        gender: gender || null,
        relationshipType,
        goal: goal || null,
        context: context || null,
        userIdentityMapping: userIdentityMapping ? JSON.parse(JSON.stringify(userIdentityMapping)) : null,
      },
    });

    return NextResponse.json({ 
      success: true, 
      persona, 
      isExisting: !!existingPersona 
    });
  } catch (error: any) {
    console.error('Error creating persona:', error);
    return NextResponse.json(
      { error: 'Failed to create persona' },
      { status: 500 }
    );
  }
}


