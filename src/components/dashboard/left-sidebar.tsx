'use client';

import { Settings, LogOut, Menu, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState, useCallback } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useDashboardStore } from '@/store/dashboard-store';

interface PersonaCard {
  id: string;
  name: string;
  relationshipType: string;
  active?: boolean;
}

interface LeftSidebarProps {
  socialStyle?: string;
  activePersonaId?: string;
  onPersonaSelect?: (personaId: string) => void;
  onAddConnection?: () => void;
  profile?: {
    name?: string | null;
    gender?: string | null;
    attachment?: string | null;
    commStyle?: string | null;
    email?: string;
  };
}

const socialStyleMap: Record<string, string> = {
  SECURE_ASSERTIVE: '✨ Steady Guardian',
  SECURE_DIRECT: '🎯 Confident Leader',
  SECURE_RESERVED: '🤝 Thoughtful Anchor',
  ANXIOUS_ASSERTIVE: '💫 Eager Connector',
  ANXIOUS_DIRECT: '⚡ Passionate Advocate',
  ANXIOUS_PASSIVE_AGGRESSIVE: '🌊 Subtle Navigator',
  AVOIDANT_ASSERTIVE: '🛡️ Independent Strategist',
  AVOIDANT_DIRECT: '🎪 Bold Individualist',
  AVOIDANT_RESERVED: '🔒 Quiet Observer',
};

function getSocialStyle(attachment?: string, commStyle?: string): string {
  if (!attachment || !commStyle || attachment === 'UNKNOWN' || commStyle === 'UNKNOWN') {
    return '✨ Discovering...';
  }
  const key = `${attachment}_${commStyle}`;
  return socialStyleMap[key] || '✨ Discovering...';
}

export function LeftSidebar({
  socialStyle,
  activePersonaId,
  onPersonaSelect,
  onAddConnection,
  profile,
}: LeftSidebarProps) {
  const [personaCards, setPersonaCards] = useState<PersonaCard[]>([]);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [profileData, setProfileData] = useState({
    name: profile?.name || '',
    gender: (profile?.gender as 'Male' | 'Female') || 'Male',
    attachment: profile?.attachment || 'UNKNOWN',
    commStyle: profile?.commStyle || 'UNKNOWN',
  });
  const [isSaving, setIsSaving] = useState(false);
  const router = useRouter();
  const { circleDrawerOpen, setCircleDrawerOpen } = useDashboardStore();

  // Update profileData when profile prop changes
  useEffect(() => {
    if (profile) {
      setProfileData({
        name: profile.name || '',
        gender: (profile.gender as 'Male' | 'Female') || 'Male',
        attachment: profile.attachment || 'UNKNOWN',
        commStyle: profile.commStyle || 'UNKNOWN',
      });
    }
  }, [profile]);

  const fetchPersonas = useCallback(async () => {
    try {
      const response = await fetch('/api/personas/list');
      if (response.ok) {
        const data = await response.json();
        setPersonaCards(
          data.personas.map((p: any) => ({
            id: p.id,
            name: p.name,
            relationshipType: p.relationshipType,
            active: p.id === activePersonaId,
          }))
        );
      }
    } catch (error) {
      console.error('Error fetching personas:', error);
    }
  }, [activePersonaId]);

  useEffect(() => {
    fetchPersonas();
  }, [fetchPersonas]);

  // Listen for persona updates
  useEffect(() => {
    const handlePersonasUpdate = () => {
      fetchPersonas();
    };
    window.addEventListener('personas-updated', handlePersonasUpdate);
    return () => {
      window.removeEventListener('personas-updated', handlePersonasUpdate);
    };
  }, [fetchPersonas]);

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/');
  };

  const handleAddClick = () => {
    onAddConnection?.();
  };

  const handleDeletePersona = async (personaId: string, personaName: string, e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent card click
    
    if (!confirm(`Are you sure you want to delete "${personaName}"? This will permanently delete all messages and analysis history for this connection.`)) {
      return;
    }

    try {
      const response = await fetch(`/api/personas/delete?id=${personaId}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        // Clear active persona if it was deleted
        if (activePersonaId === personaId) {
          const { setActivePersonaId } = useDashboardStore.getState();
          setActivePersonaId(null);
        }
        
        // Refresh persona list
        fetchPersonas();
        
        // Dispatch event to update other components (like Connection Galaxy)
        window.dispatchEvent(new Event('personas-updated'));
        
        // If we're on the chat page for this persona, redirect to dashboard
        if (window.location.pathname.startsWith(`/chat/${personaId}`)) {
          router.push('/dashboard');
        }
      } else {
        const error = await response.json();
        alert(error.error || 'Failed to delete persona. Please try again.');
      }
    } catch (error) {
      console.error('Error deleting persona:', error);
      alert('Failed to delete persona. Please try again.');
    }
  };

  return (
    <>
      {/* Desktop Sidebar - Always visible */}
      <aside className="hidden md:flex flex-col w-[250px] h-full bg-[#26201D] border-r border-[#3D2A1F] overflow-hidden">
          {/* Top Section */}
          <div className="p-4 space-y-4 border-b border-[#3D2A1F]">
            <h1 className="text-xl font-bold" style={{ color: 'rgba(255, 245, 240, 0.87)' }}>Echoes</h1>
            <div className="bg-[#1A1412] border border-[#3D2A1F] rounded-lg p-3">
              <p className="text-xs mb-1" style={{ color: 'rgba(255, 245, 240, 0.6)' }}>Your Social Style</p>
              <p className="text-sm font-medium" style={{ color: 'rgba(255, 245, 240, 0.87)' }}>{socialStyle}</p>
            </div>
          </div>

          {/* Middle Section - Persona Cards */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'rgba(255, 245, 240, 0.6)' }}>
                The Circle
              </p>
              <button
                onClick={handleAddClick}
                className="p-1.5 hover:bg-[#3D2A1F] rounded-lg transition-colors"
                aria-label="Add connection"
              >
                <Plus className="h-4 w-4" style={{ color: 'rgba(255, 245, 240, 0.87)' }} />
              </button>
            </div>
            {personaCards.length === 0 ? (
              <p className="text-xs" style={{ color: 'rgba(255, 245, 240, 0.6)' }}>No personas yet</p>
            ) : (
            personaCards.map((persona) => (
              <div
                key={persona.id}
                onClick={() => {
                  onPersonaSelect?.(persona.id);
                  // Navigate to full-screen chat view
                  window.location.href = `/chat/${persona.id}`;
                }}
                className={`p-3 rounded-lg border cursor-pointer transition-colors relative group ${
                  persona.active
                    ? 'bg-[#3D2A1F] border-primary/20'
                    : 'bg-[#1A1412] border-[#3D2A1F] hover:bg-[#26201D]'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <p className="text-sm font-medium" style={{ color: 'rgba(255, 245, 240, 0.87)' }}>{persona.name}</p>
                    <p className="text-xs mt-1" style={{ color: 'rgba(255, 245, 240, 0.6)' }}>{persona.relationshipType}</p>
                  </div>
                  <button
                    onClick={(e) => handleDeletePersona(persona.id, persona.name, e)}
                    className="opacity-0 group-hover:opacity-100 p-1.5 hover:bg-[#3D2A1F] rounded transition-all"
                    style={{ color: 'rgba(239, 68, 68, 0.8)' }}
                    aria-label={`Delete ${persona.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

          {/* Bottom Section */}
          <div className="p-4 space-y-2 border-t border-[#3D2A1F]">
            <button
              onClick={() => setIsSettingsOpen(true)}
              className="w-full flex items-center gap-2 p-2 rounded-lg hover:bg-[#3D2A1F] transition-colors"
              style={{ color: 'rgba(255, 245, 240, 0.87)' }}
              aria-label="Settings"
            >
              <Settings className="h-4 w-4" />
              <span className="text-sm">Settings</span>
            </button>
            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-2 p-2 rounded-lg hover:bg-[#3D2A1F] transition-colors"
              style={{ color: 'rgba(255, 245, 240, 0.87)' }}
              aria-label="Logout"
            >
              <LogOut className="h-4 w-4" />
              <span className="text-sm">Logout</span>
            </button>
            <button
              onClick={async () => {
                if (confirm('Are you sure you want to delete your account? This action cannot be undone.')) {
                  try {
                    const response = await fetch('/api/user/delete', {
                      method: 'DELETE',
                    });
                    if (response.ok) {
                      await handleLogout();
                    } else {
                      alert('Failed to delete account. Please try again.');
                    }
                  } catch (error) {
                    console.error('Error deleting account:', error);
                    alert('Failed to delete account. Please try again.');
                  }
                }
              }}
              className="w-full flex items-center gap-2 p-2 rounded-lg hover:bg-destructive/20 transition-colors text-destructive"
              aria-label="Delete Account"
            >
              <Trash2 className="h-4 w-4" />
              <span className="text-sm">Delete Account</span>
            </button>
          </div>
        </aside>

      {/* Mobile Drawer - Zustand controlled */}
      <Sheet open={circleDrawerOpen} onOpenChange={setCircleDrawerOpen}>
        <SheetContent side="left" className="w-[250px] p-0 bg-[#26201D]">
          <div className="flex flex-col h-full">
            <div className="p-4 space-y-4 border-b border-[#3D2A1F]">
              <h1 className="text-xl font-bold" style={{ color: 'rgba(255, 245, 240, 0.87)' }}>Echoes</h1>
              <div className="bg-[#1A1412] border border-[#3D2A1F] rounded-lg p-3">
                <p className="text-xs mb-1" style={{ color: 'rgba(255, 245, 240, 0.6)' }}>Your Social Style</p>
                <p className="text-sm font-medium" style={{ color: 'rgba(255, 245, 240, 0.87)' }}>{socialStyle}</p>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'rgba(255, 245, 240, 0.6)' }}>
                  The Circle
                </p>
                <button
                  onClick={handleAddClick}
                  className="p-1.5 hover:bg-[#3D2A1F] rounded-lg transition-colors"
                  aria-label="Add connection"
                >
                  <Plus className="h-4 w-4" style={{ color: 'rgba(255, 245, 240, 0.87)' }} />
                </button>
              </div>
              {personaCards.length === 0 ? (
                <p className="text-xs" style={{ color: 'rgba(255, 245, 240, 0.6)' }}>No personas yet</p>
              ) : (
                personaCards.map((persona) => (
                  <div
                    key={persona.id}
                    onClick={() => {
                      onPersonaSelect?.(persona.id);
                      setCircleDrawerOpen(false);
                    }}
                    className={`p-3 rounded-lg border cursor-pointer transition-colors relative group ${
                      persona.active
                        ? 'bg-[#3D2A1F] border-primary/20'
                        : 'bg-[#1A1412] border-[#3D2A1F] hover:bg-[#26201D]'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <p className="text-sm font-medium" style={{ color: 'rgba(255, 245, 240, 0.87)' }}>{persona.name}</p>
                        <p className="text-xs mt-1" style={{ color: 'rgba(255, 245, 240, 0.6)' }}>{persona.relationshipType}</p>
                      </div>
                      <button
                        onClick={(e) => {
                          handleDeletePersona(persona.id, persona.name, e);
                          setCircleDrawerOpen(false);
                        }}
                        className="opacity-0 group-hover:opacity-100 p-1.5 hover:bg-[#3D2A1F] rounded transition-all"
                        style={{ color: 'rgba(239, 68, 68, 0.8)' }}
                        aria-label={`Delete ${persona.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="p-4 space-y-2 border-t border-[#3D2A1F]">
              <button
                onClick={() => {
                  setIsSettingsOpen(true);
                  setCircleDrawerOpen(false);
                }}
                className="w-full flex items-center gap-2 p-2 rounded-lg hover:bg-[#3D2A1F] transition-colors"
                style={{ color: 'rgba(255, 245, 240, 0.87)' }}
              >
                <Settings className="h-4 w-4" />
                <span className="text-sm">Settings</span>
              </button>
              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-2 p-2 rounded-lg hover:bg-[#3D2A1F] transition-colors"
                style={{ color: 'rgba(255, 245, 240, 0.87)' }}
              >
                <LogOut className="h-4 w-4" />
                <span className="text-sm">Logout</span>
              </button>
              <button
                onClick={async () => {
                  if (confirm('Are you sure you want to delete your account? This action cannot be undone.')) {
                    try {
                      const response = await fetch('/api/user/delete', {
                        method: 'DELETE',
                      });
                      if (response.ok) {
                        await handleLogout();
                      } else {
                        alert('Failed to delete account. Please try again.');
                      }
                    } catch (error) {
                      console.error('Error deleting account:', error);
                      alert('Failed to delete account. Please try again.');
                    }
                  }
                }}
                className="w-full flex items-center gap-2 p-2 rounded-lg hover:bg-destructive/20 transition-colors text-destructive"
                aria-label="Delete Account"
              >
                <Trash2 className="h-4 w-4" />
                <span className="text-sm">Delete Account</span>
              </button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* Settings Dialog */}
      <Dialog open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
        <DialogContent className="bg-[#26201D] border-[#3D2A1F] max-w-md">
          <DialogHeader>
            <DialogTitle style={{ color: 'rgba(255, 245, 240, 0.87)' }}>Settings</DialogTitle>
          </DialogHeader>
          <div className="space-y-6 py-4">
            {/* Email (Read-only) */}
            <div className="space-y-2">
              <label className="text-xs font-medium block" style={{ color: 'rgba(255, 245, 240, 0.6)' }}>
                Email
              </label>
              <input
                type="email"
                value={profile?.email || ''}
                disabled
                className="w-full px-3 py-2 rounded-lg border"
                style={{
                  backgroundColor: '#1A1412',
                  borderColor: '#3D2A1F',
                  color: 'rgba(255, 245, 240, 0.6)',
                  cursor: 'not-allowed',
                }}
              />
            </div>

            {/* Name */}
            <div className="space-y-2">
              <label className="text-xs font-medium block" style={{ color: 'rgba(255, 245, 240, 0.6)' }}>
                Name
              </label>
              <input
                type="text"
                value={profileData.name}
                onChange={(e) => setProfileData({ ...profileData, name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border"
                style={{
                  backgroundColor: '#1A1412',
                  borderColor: '#3C2A21',
                  color: '#E7DEC8',
                }}
                placeholder="Enter your name"
              />
            </div>

            {/* Gender */}
            <div className="space-y-2">
              <label className="text-xs font-medium block" style={{ color: 'rgba(255, 245, 240, 0.6)' }}>
                Gender
              </label>
              <div className="flex gap-2">
                <button
                  onClick={() => setProfileData({ ...profileData, gender: 'Male' })}
                  className={`flex-1 py-2 px-4 rounded-lg border transition-colors ${
                    profileData.gender === 'Male' ? 'font-medium' : ''
                  }`}
                  style={{
                    backgroundColor: profileData.gender === 'Male' ? '#14B8A6' : '#1A120B',
                    borderColor: profileData.gender === 'Male' ? '#14B8A6' : '#3C2A21',
                    color: profileData.gender === 'Male' ? '#1A120B' : '#E7DEC8',
                  }}
                >
                  Male
                </button>
                <button
                  onClick={() => setProfileData({ ...profileData, gender: 'Female' })}
                  className={`flex-1 py-2 px-4 rounded-lg border transition-colors ${
                    profileData.gender === 'Female' ? 'font-medium' : ''
                  }`}
                  style={{
                    backgroundColor: profileData.gender === 'Female' ? '#14B8A6' : '#1A120B',
                    borderColor: profileData.gender === 'Female' ? '#14B8A6' : '#3C2A21',
                    color: profileData.gender === 'Female' ? '#1A120B' : '#E7DEC8',
                  }}
                >
                  Female
                </button>
              </div>
            </div>

            {/* Attachment Style */}
            <div className="space-y-2">
              <label className="text-xs font-medium block" style={{ color: 'rgba(255, 245, 240, 0.6)' }}>
                Attachment Style
              </label>
              <select
                value={profileData.attachment}
                onChange={(e) => setProfileData({ ...profileData, attachment: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border"
                style={{
                  backgroundColor: '#1A1412',
                  borderColor: '#3C2A21',
                  color: '#E7DEC8',
                }}
              >
                <option value="UNKNOWN">Select attachment style</option>
                <option value="SECURE">Secure</option>
                <option value="ANXIOUS">Anxious</option>
                <option value="AVOIDANT">Avoidant</option>
              </select>
            </div>

            {/* Communication Style */}
            <div className="space-y-2">
              <label className="text-xs font-medium block" style={{ color: 'rgba(255, 245, 240, 0.6)' }}>
                Communication Style
              </label>
              <select
                value={profileData.commStyle}
                onChange={(e) => setProfileData({ ...profileData, commStyle: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border"
                style={{
                  backgroundColor: '#1A1412',
                  borderColor: '#3C2A21',
                  color: '#E7DEC8',
                }}
              >
                <option value="UNKNOWN">Select communication style</option>
                <option value="ASSERTIVE">Assertive</option>
                <option value="DIRECT">Direct</option>
                <option value="RESERVED">Reserved</option>
                <option value="PASSIVE_AGGRESSIVE">Passive Aggressive</option>
              </select>
            </div>

            {/* Social Style Display */}
            <div className="space-y-2">
              <p className="text-xs font-medium" style={{ color: 'rgba(255, 245, 240, 0.6)' }}>
                Your Social Style
              </p>
              <p className="text-sm font-medium" style={{ color: 'rgba(255, 245, 240, 0.87)' }}>
                {getSocialStyle(profileData.attachment, profileData.commStyle)}
              </p>
            </div>

            {/* Retake Assessment Button */}
            <div className="pt-2 border-t border-[#3D2A1F]">
              <button
                onClick={() => {
                  if (confirm('This will redirect you to retake the assessment. Continue?')) {
                    router.push('/onboarding');
                  }
                }}
                className="w-full py-2.5 px-4 rounded-lg font-medium transition-colors text-sm"
                style={{
                  backgroundColor: '#3C2A21',
                  borderColor: '#3C2A21',
                  color: '#E7DEC8',
                  border: '1px solid',
                }}
              >
                Retake Assessment
              </button>
            </div>

            {/* Save Button */}
            <button
              onClick={async () => {
                setIsSaving(true);
                try {
                  const response = await fetch('/api/profile/update', {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      name: profileData.name || null,
                      gender: profileData.gender,
                      attachment: profileData.attachment === 'UNKNOWN' ? null : profileData.attachment,
                      commStyle: profileData.commStyle === 'UNKNOWN' ? null : profileData.commStyle,
                    }),
                  });

                  if (response.ok) {
                    setIsSettingsOpen(false);
                    // Refresh the page to update the social style in the sidebar
                    window.location.reload();
                  } else {
                    const error = await response.json();
                    alert(error.error || 'Failed to update profile');
                  }
                } catch (error) {
                  console.error('Error updating profile:', error);
                  alert('Failed to update profile. Please try again.');
                } finally {
                  setIsSaving(false);
                }
              }}
              disabled={isSaving}
              className="w-full py-3 px-6 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              style={{
                backgroundColor: '#14B8A6',
                color: '#1A120B',
              }}
            >
              {isSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </DialogContent>
      </Dialog>

    </>
  );
}

export function getSocialStyleLabel(attachment?: string, commStyle?: string): string {
  return getSocialStyle(attachment, commStyle);
}

