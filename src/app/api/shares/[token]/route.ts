import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;

    const share = await prisma.share.findUnique({
      where: { shareToken: token },
    });

    if (!share) {
      return NextResponse.json({ error: 'Share not found' }, { status: 404 });
    }

    // Check if share has expired
    if (share.expiresAt && share.expiresAt < new Date()) {
      return NextResponse.json({ error: 'Share expired' }, { status: 410 });
    }

    // Get the latest analysis for this persona if targetPersonaId exists
    let analysisData: any = null;
    let personaName = 'this connection';
    
    if (share.targetPersonaId) {
      // Get persona info
      const persona = await prisma.targetPersona.findUnique({
        where: { id: share.targetPersonaId },
        select: { name: true },
      });
      
      if (persona) {
        personaName = persona.name;
      }
      
      // Get latest analysis
      const latestAnalysis = await prisma.analysisHistory.findFirst({
        where: { targetPersonaId: share.targetPersonaId },
        orderBy: { timestamp: 'desc' },
      });
      
      if (latestAnalysis) {
        const personalitySnapshot = typeof latestAnalysis.personalitySnapshot === 'object' 
          ? latestAnalysis.personalitySnapshot 
          : (typeof latestAnalysis.personalitySnapshot === 'string' 
            ? JSON.parse(latestAnalysis.personalitySnapshot) 
            : {});
        
        const relationshipArc = typeof latestAnalysis.relationshipArc === 'object'
          ? latestAnalysis.relationshipArc
          : (typeof latestAnalysis.relationshipArc === 'string'
            ? JSON.parse(latestAnalysis.relationshipArc)
            : null);
        
        const actionPlan = typeof latestAnalysis.actionPlan === 'object'
          ? latestAnalysis.actionPlan
          : (typeof latestAnalysis.actionPlan === 'string'
            ? JSON.parse(latestAnalysis.actionPlan)
            : null);
        
        // Extract insights from tagged messages if available
        const taggedMessages = personalitySnapshot.taggedMessages || [];
        const insights: string[] = [];
        
        if (latestAnalysis.currentVibe) {
          insights.push(latestAnalysis.currentVibe);
        }
        
        if (actionPlan?.tacticalMove) {
          insights.push(actionPlan.tacticalMove);
        }
        
        if (actionPlan?.goalProgress) {
          insights.push(actionPlan.goalProgress);
        }
        
        // Calculate rapport score from snapshot if available
        const rapportScore = personalitySnapshot.rapportScore || 50;
        
        analysisData = {
          personaName,
          rapportScore,
          insights: insights.length > 0 ? insights : ['Building connection...'],
          personalitySnapshot: {
            communicationStyle: personalitySnapshot.communicationStyle || 'Not yet analyzed',
            emotionalPatterns: personalitySnapshot.emotionalPatterns || 'Not yet analyzed',
            interests: Array.isArray(personalitySnapshot.interests) ? personalitySnapshot.interests : [],
            responsePatterns: personalitySnapshot.responsePatterns || 'Not yet analyzed',
          },
          relationshipArc,
          actionPlan,
          dailyBriefingUrl: latestAnalysis.dailyBriefingUrl,
          audioUrl: latestAnalysis.audioUrl || latestAnalysis.dailyBriefingUrl,
        };
      }
    }
    
    // Return actual analysis data or fallback
    return NextResponse.json(
      analysisData || {
        personaName,
        rapportScore: 50,
        insights: ['Analysis in progress...'],
        personalitySnapshot: {
          communicationStyle: 'Not yet analyzed',
          emotionalPatterns: 'Not yet analyzed',
          interests: [],
          responsePatterns: 'Not yet analyzed',
        },
      }
    );
  } catch (error: any) {
    console.error('Error fetching share:', error);
    return NextResponse.json(
      { error: 'Failed to fetch share' },
      { status: 500 }
    );
  }
}

