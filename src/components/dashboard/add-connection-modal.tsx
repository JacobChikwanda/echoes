'use client';

import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useDashboardStore } from '@/store/dashboard-store';

interface AddConnectionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function AddConnectionModal({
  open,
  onOpenChange,
  onSuccess,
}: AddConnectionModalProps) {
  const [name, setName] = useState('');
  const [relationshipType, setRelationshipType] = useState<'Friend' | 'Date' | 'Boss'>('Friend');
  const [context, setContext] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { setActivePersonaId } = useDashboardStore();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const response = await fetch('/api/personas/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, relationshipType, context }),
      });

      if (!response.ok) {
        throw new Error('Failed to create connection');
      }

      const data = await response.json();
      
      // Set the new persona as active
      if (data.persona?.id) {
        setActivePersonaId(data.persona.id);
      }

      setName('');
      setContext('');
      setRelationshipType('Friend');
      onOpenChange(false);
      onSuccess();
    } catch (error) {
      console.error('Error creating connection:', error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Connection</DialogTitle>
          <DialogDescription>
            Add a new person to your circle to start tracking your relationship.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="name" className="text-sm font-medium">
              Name
            </label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full px-3 py-2 border border-border rounded-lg bg-input text-foreground"
              placeholder="Enter their name"
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="relationshipType" className="text-sm font-medium">
              Relationship Type
            </label>
            <select
              id="relationshipType"
              value={relationshipType}
              onChange={(e) =>
                setRelationshipType(e.target.value as 'Friend' | 'Date' | 'Boss')
              }
              className="w-full px-3 py-2 border border-border rounded-lg bg-input text-foreground"
            >
              <option value="Friend">Friend</option>
              <option value="Date">Date</option>
              <option value="Boss">Boss</option>
            </select>
          </div>
          <div className="space-y-2">
            <label htmlFor="context" className="text-sm font-medium">
              Context
            </label>
            <textarea
              id="context"
              value={context}
              onChange={(e) => setContext(e.target.value)}
              rows={3}
              className="w-full px-3 py-2 border border-border rounded-lg bg-input text-foreground resize-none"
              placeholder="e.g., We met at a cafe, she's very introverted"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isLoading}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isLoading || !name}>
              {isLoading ? 'Saving...' : 'Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

