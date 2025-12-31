'use client';

import { useState, useEffect } from 'react';
import { LeftSidebar, getSocialStyleLabel } from './left-sidebar';
import { CenterStage } from './center-stage';
import { RightSidebar } from './right-sidebar';
import { RelationshipCommandCenter } from './relationship-command-center';
import { AddConnectionModalV2 } from './add-connection-modal-v2';
import { useDashboardStore } from '@/store/dashboard-store';

interface DashboardViewProps {
  profile: {
    attachment?: string | null;
    commStyle?: string | null;
    name?: string | null;
    gender?: string | null;
    email?: string;
  };
}

export function DashboardView({ profile }: DashboardViewProps) {
  const socialStyle = getSocialStyleLabel(profile.attachment || undefined, profile.commStyle || undefined);
  const { activePersonaId, setActivePersonaId } = useDashboardStore();
  const [selectedMessageId, setSelectedMessageId] = useState<string | undefined>();
  const [activePersonaName, setActivePersonaName] = useState<string | undefined>();
  const [nextMove, setNextMove] = useState<string | undefined>();
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);

  useEffect(() => {
    if (activePersonaId) {
      fetchPersonaName();
      fetchAnalysis();
    } else {
      setActivePersonaName(undefined);
      setNextMove(undefined);
    }
  }, [activePersonaId]);

  const fetchPersonaName = async () => {
    if (!activePersonaId) return;
    try {
      const response = await fetch('/api/personas/list');
      if (response.ok) {
        const data = await response.json();
        const persona = data.personas.find((p: any) => p.id === activePersonaId);
        if (persona) {
          setActivePersonaName(persona.name);
        }
      }
    } catch (error) {
      console.error('Error fetching persona name:', error);
    }
  };

  const fetchAnalysis = async () => {
    if (!activePersonaId) return;
    setIsAnalyzing(true);
    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetPersonaId: activePersonaId }),
      });
      if (response.ok) {
        const data = await response.json();
        setNextMove(data.nextMove);
      }
    } catch (error) {
      console.error('Error fetching analysis:', error);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleMessagesSynced = () => {
    // Re-fetch analysis after messages are synced
    if (activePersonaId) {
      fetchAnalysis();
    }
  };

  const handlePersonaSelect = (personaId: string) => {
    setActivePersonaId(personaId);
    setSelectedMessageId(undefined);
  };

  const handleMessageClick = (messageId: string) => {
    setSelectedMessageId(messageId);
  };

  const handleAddConnection = () => {
    setShowAddModal(true);
  };

  const handleAddSuccess = () => {
    setShowAddModal(false);
    // Refresh persona list in sidebar by triggering a re-render
    // The modal will automatically set the active persona via Zustand
    if (activePersonaId) {
      fetchPersonaName();
    }
  };

  return (
    <>
      <div className="flex h-full w-full overflow-hidden bg-[#1A1412]">
        {/* Left Sidebar - Always visible, even when no active persona */}
        <div className="hidden md:block w-[250px] flex-shrink-0">
          <LeftSidebar
            socialStyle={socialStyle}
            activePersonaId={activePersonaId}
            onPersonaSelect={handlePersonaSelect}
            onAddConnection={handleAddConnection}
            profile={profile}
          />
        </div>

        {/* Center Stage + Right Sidebar Area */}
        {!activePersonaId ? (
          /* Relationship Command Center - Fills entire remaining area */
          <div className="flex-1 h-full overflow-hidden">
            <RelationshipCommandCenter
              socialStyle={socialStyle}
              onAddConnection={handleAddConnection}
              userGender={profile.gender as 'Male' | 'Female' | undefined}
            />
          </div>
        ) : (
          <>
            {/* Center Stage - Takes available space */}
            <div className="flex-1 h-full overflow-hidden min-w-0">
              <CenterStage
                activePersonaId={activePersonaId || undefined}
                activePersona={activePersonaName}
                selectedMessageId={selectedMessageId}
                onMessageClick={handleMessageClick}
                onAddConnection={handleAddConnection}
                onMessagesSynced={handleMessagesSynced}
                nextMove={nextMove}
                isAnalyzing={isAnalyzing}
              />
            </div>

            {/* Right Sidebar - Takes remaining space (full-width panel) */}
            <RightSidebar
              rapportScore={85}
              selectedMessageId={selectedMessageId}
              targetPersonaId={activePersonaId}
            />
          </>
        )}
      </div>

      {/* Add Connection Modal */}
      <AddConnectionModalV2
        open={showAddModal}
        onOpenChange={setShowAddModal}
        onSuccess={() => {
          handleAddSuccess();
          // Force sidebar to refresh by triggering a small delay
          setTimeout(() => {
            window.dispatchEvent(new Event('personas-updated'));
          }, 100);
        }}
      />
    </>
  );
}

