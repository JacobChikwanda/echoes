'use client';

import { motion } from 'framer-motion';
import { Target, Zap, TrendingUp } from 'lucide-react';

interface ActionPlanProps {
  actionPlan: {
    tacticalMove: string;
    energyAdjustment: string;
    goalProgress: string;
  };
  successRate?: number;
  growthRate?: number;
}

export function ActionPlan({ actionPlan, successRate, growthRate }: ActionPlanProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-4"
    >
      <h3 className="text-sm font-semibold mb-3" style={{ color: '#E7DEC8' }}>
        Your Roadmap
      </h3>

      {/* Tactical Move */}
      <div
        className="p-3 rounded-lg"
        style={{ backgroundColor: '#3C2A21' }}
      >
        <div className="flex items-start gap-2 mb-1">
          <Target className="h-4 w-4 mt-0.5 flex-shrink-0" style={{ color: '#14B8A6' }} />
          <p className="text-xs font-medium" style={{ color: '#E7DEC8' }}>
            The Tactical Move
          </p>
        </div>
        <p className="text-xs leading-relaxed ml-6" style={{ color: 'rgba(231, 222, 200, 0.8)' }}>
          {actionPlan.tacticalMove}
        </p>
      </div>

      {/* Energy Adjustment */}
      <div
        className="p-3 rounded-lg"
        style={{ backgroundColor: '#3C2A21' }}
      >
        <div className="flex items-start gap-2 mb-1">
          <Zap className="h-4 w-4 mt-0.5 flex-shrink-0" style={{ color: '#14B8A6' }} />
          <p className="text-xs font-medium" style={{ color: '#E7DEC8' }}>
            The Energy Adjustment
          </p>
        </div>
        <p className="text-xs leading-relaxed ml-6" style={{ color: 'rgba(231, 222, 200, 0.8)' }}>
          {actionPlan.energyAdjustment}
        </p>
      </div>

      {/* Goal Check */}
      <div
        className="p-3 rounded-lg"
        style={{ backgroundColor: '#3C2A21' }}
      >
        <div className="flex items-start gap-2 mb-1">
          <TrendingUp className="h-4 w-4 mt-0.5 flex-shrink-0" style={{ color: '#14B8A6' }} />
          <p className="text-xs font-medium" style={{ color: '#E7DEC8' }}>
            The Goal Check
          </p>
        </div>
        <p className="text-xs leading-relaxed ml-6" style={{ color: 'rgba(231, 222, 200, 0.8)' }}>
          {actionPlan.goalProgress}
        </p>
      </div>

      {/* Success Rate & Growth Rate */}
      {(successRate !== undefined || growthRate !== undefined) && (
        <div className="grid grid-cols-2 gap-2 pt-2">
          {successRate !== undefined && (
            <div
              className="p-2 rounded-lg text-center"
              style={{ backgroundColor: '#3C2A21' }}
            >
              <p className="text-xs mb-1" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
                Success Rate
              </p>
              <p className="text-lg font-semibold" style={{ color: '#14B8A6' }}>
                {successRate}%
              </p>
            </div>
          )}
          {growthRate !== undefined && (
            <div
              className="p-2 rounded-lg text-center"
              style={{ backgroundColor: '#3C2A21' }}
            >
              <p className="text-xs mb-1" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
                Growth Rate
              </p>
              <p className="text-lg font-semibold" style={{ color: '#14B8A6' }}>
                {growthRate}%
              </p>
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}

