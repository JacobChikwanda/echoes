import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { runProgressiveAnalysis } from '@/lib/progressive-analysis';

export async function POST(request: NextRequest) {
  try {
    // Find all in-progress or partial analyses that need continuation
    // Only continue if last run was more than 30 seconds ago (to avoid duplicate runs)
    const thirtySecondsAgo = new Date(Date.now() - 30000);
    
    const inProgressAnalyses = await prisma.analysisHistory.findMany({
      where: {
        analysisStatus: { in: ['in-progress', 'partial'] },
        OR: [
          { lastAnalysisRun: null },
          { lastAnalysisRun: { lt: thirtySecondsAgo } },
        ],
      },
      include: {
        targetPersona: {
          select: {
            id: true,
            name: true,
            goal: true,
          },
        },
      },
      take: 10, // Limit to 10 at a time to avoid overwhelming the system
    });
    
    if (inProgressAnalyses.length === 0) {
      return NextResponse.json({ 
        success: true, 
        continued: 0,
        message: 'No analyses need continuation' 
      });
    }
    
    const results = [];
    
    for (const analysis of inProgressAnalyses) {
      try {
        const personaName = analysis.targetPersona?.name || 'Unknown';
        const personaGoal = analysis.targetPersona?.goal || undefined;
        
        // Get snapshot context and relationship arc from analysis
        const snapshotContext = analysis.personalitySnapshot 
          ? `Previous analysis: ${JSON.stringify(analysis.personalitySnapshot)}`
          : undefined;
        
        const relationshipArc = analysis.relationshipArc || undefined;
        
        const result = await runProgressiveAnalysis({
          targetPersonaId: analysis.targetPersonaId,
          personaName,
          personaGoal,
          snapshotContext,
          relationshipArc,
          batchSize: 10,
          maxRetries: 3,
          retryDelay: 2000,
        });
        
        results.push({
          targetPersonaId: analysis.targetPersonaId,
          personaName,
          success: result.success,
          processed: result.processed,
          failed: result.failed.length,
          status: result.status,
        });
        
        // If analysis is now complete, trigger audio generation
        if (result.status === 'complete') {
          try {
            // Trigger audio generation in background (don't wait)
            fetch(`${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/analyze/generate-audio`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ targetPersonaId: analysis.targetPersonaId }),
            }).catch(err => {
              console.error(`Failed to trigger audio generation for ${analysis.targetPersonaId}:`, err);
            });
          } catch (e) {
            console.error(`Error triggering audio generation:`, e);
          }
        }
      } catch (error: any) {
        console.error(`Error continuing analysis for ${analysis.targetPersonaId}:`, error);
        results.push({
          targetPersonaId: analysis.targetPersonaId,
          personaName: analysis.targetPersona?.name || 'Unknown',
          success: false,
          error: error.message,
        });
      }
    }
    
    return NextResponse.json({ 
      success: true, 
      continued: inProgressAnalyses.length,
      results 
    });
  } catch (error: any) {
    console.error('Error continuing analysis:', error);
    return NextResponse.json({ 
      error: 'Failed to continue analysis',
      details: error.message 
    }, { status: 500 });
  }
}

// Also support GET for cron jobs
export async function GET(request: NextRequest) {
  return POST(request);
}

