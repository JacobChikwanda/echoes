'use client';

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useRouter } from 'next/navigation';

interface PersonaNode {
  id: string;
  name: string;
  energyLevel?: number;
  rapportScore?: number;
  x: number;
  y: number;
}

interface ConnectionGalaxyProps {
  personas: Array<{
    id: string;
    name: string;
    energyLevel?: number;
    rapportScore?: number;
  }>;
  onNodeClick: (personaId: string) => void;
}

export function ConnectionGalaxy({ personas, onNodeClick }: ConnectionGalaxyProps) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [nodes, setNodes] = useState<PersonaNode[]>([]);
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const [showLegend, setShowLegend] = useState(false);
  const [center, setCenter] = useState({ x: 400, y: 300 });

  useEffect(() => {
    // Calculate positions based on rapport score
    const calculatePositions = () => {
      if (personas.length === 0) {
        setNodes([]);
        return;
      }

      // Get container dimensions for centering
      const containerWidth = containerRef.current?.clientWidth || 800;
      const containerHeight = containerRef.current?.clientHeight || 600;
      const centerX = containerWidth / 2;
      const centerY = containerHeight / 2;
      
      setCenter({ x: centerX, y: centerY });

      // Sort personas by rapport score (highest first) for better visual distribution
      const sortedPersonas = [...personas].sort((a, b) => {
        const scoreA = a.rapportScore || 50;
        const scoreB = b.rapportScore || 50;
        return scoreB - scoreA;
      });

      // Initialize nodes positioned by rapport score
      // Closer to center = stronger relationship (higher rapport score)
      // Farther from center = weaker relationship (lower rapport score)
      const maxRadius = Math.min(containerWidth, containerHeight) * 0.35; // Max distance from center
      const minRadius = 80; // Minimum distance from center (for strongest connections)

      const initialNodes: PersonaNode[] = sortedPersonas.map((persona, index) => {
        const rapportScore = persona.rapportScore || 50;
        
        // Calculate radius based on rapport score (inverse: higher score = closer)
        // Score 0-100 maps to radius maxRadius to minRadius
        const normalizedScore = rapportScore / 100; // 0 to 1
        const radius = maxRadius - (normalizedScore * (maxRadius - minRadius));
        
        // Distribute evenly around circle, but start from top
        const angle = (index / sortedPersonas.length) * Math.PI * 2 - Math.PI / 2; // Start from top
        
        return {
          id: persona.id,
          name: persona.name,
          energyLevel: persona.energyLevel || 50,
          rapportScore: rapportScore,
          x: centerX + Math.cos(angle) * radius,
          y: centerY + Math.sin(angle) * radius,
        };
      });

      setNodes(initialNodes);
    };

    calculatePositions();
    
    // Recalculate on window resize
    const handleResize = () => {
      calculatePositions();
    };
    
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [personas]);

  const handleNodeClick = (nodeId: string) => {
    setSelectedNode(nodeId);
    // Zoom-in animation before navigation
    setTimeout(() => {
      router.push(`/chat/${nodeId}`);
    }, 300);
  };

  if (personas.length === 0) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden"
      style={{ backgroundColor: '#1A120B' }}
    >
      {/* Connection Lines - Connect each node to center (You) */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none">
        {nodes.map((node) => (
          <line
            key={`center-${node.id}`}
            x1={center.x}
            y1={center.y}
            x2={node.x}
            y2={node.y}
            stroke="rgba(20, 184, 166, 0.15)"
            strokeWidth="1"
            strokeDasharray={node.rapportScore && node.rapportScore > 70 ? '0' : '4,4'} // Dashed for weaker connections
          />
        ))}
      </svg>

      {/* Nodes */}
      <AnimatePresence>
        {nodes.map((node) => {
          const pulseScale = 1 + (node.energyLevel || 50) / 200;
          const isSelected = selectedNode === node.id;

          return (
            <motion.div
              key={node.id}
              initial={{ opacity: 0, scale: 0 }}
              animate={{
                opacity: 1,
                scale: isSelected ? 2 : 1,
                x: node.x - 30,
                y: node.y - 30,
              }}
              exit={{ opacity: 0, scale: 0 }}
              transition={{ duration: 0.3 }}
              className="absolute cursor-pointer"
              onClick={() => handleNodeClick(node.id)}
              whileHover={{ scale: 1.2 }}
            >
              {/* Pulsing glow based on energy level */}
              <motion.div
                animate={{
                  scale: [pulseScale, pulseScale * 1.1, pulseScale],
                  opacity: [0.3, 0.6, 0.3],
                }}
                transition={{
                  duration: 2,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className="absolute inset-0 rounded-full"
                style={{
                  backgroundColor: '#14B8A6',
                  filter: 'blur(10px)',
                }}
              />

              {/* Node circle */}
              <div
                className="relative w-16 h-16 rounded-full flex items-center justify-center border-2 transition-all"
                style={{
                  backgroundColor: '#3C2A21',
                  borderColor: '#14B8A6',
                  boxShadow: `0 0 ${(node.energyLevel || 50) / 2}px rgba(20, 184, 166, 0.5)`,
                }}
              >
                <span
                  className="text-lg font-semibold"
                  style={{ color: '#E7DEC8' }}
                >
                  {node.name.charAt(0).toUpperCase()}
                </span>
              </div>

              {/* Node label */}
              <div
                className="absolute top-full left-1/2 transform -translate-x-1/2 mt-2 px-2 py-1 rounded text-xs whitespace-nowrap"
                style={{
                  backgroundColor: '#3C2A21',
                  color: '#E7DEC8',
                }}
              >
                {node.name}
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>

      {/* Center - "You" Indicator */}
      <div 
        className="absolute"
        style={{
          left: `${center.x}px`,
          top: `${center.y}px`,
          transform: 'translate(-50%, -50%)',
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          className="relative"
        >
          {/* Outer glow ring */}
          <motion.div
            animate={{
              scale: [1, 1.1, 1],
              opacity: [0.3, 0.5, 0.3],
            }}
            transition={{
              duration: 3,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            className="absolute inset-0 rounded-full"
            style={{
              backgroundColor: '#14B8A6',
              filter: 'blur(15px)',
              width: '80px',
              height: '80px',
              margin: '-40px 0 0 -40px',
            }}
          />
          
          {/* Center circle */}
          <div
            className="relative w-20 h-20 rounded-full flex items-center justify-center border-2"
            style={{
              backgroundColor: '#26201D',
              borderColor: '#14B8A6',
              boxShadow: '0 0 20px rgba(20, 184, 166, 0.6)',
            }}
          >
            <span
              className="text-xl font-bold"
              style={{ color: '#14B8A6' }}
            >
              You
            </span>
          </div>
        </motion.div>
      </div>

      {/* Legend */}
      <div className="absolute bottom-4 left-4">
        <button
          onClick={() => setShowLegend(!showLegend)}
          className="px-3 py-2 rounded-lg text-xs transition-colors"
          style={{
            backgroundColor: '#3C2A21',
            color: '#E7DEC8',
            border: '1px solid #14B8A6',
          }}
        >
          {showLegend ? 'Hide' : 'Show'} Legend
        </button>
        
        {showLegend && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-2 p-4 rounded-lg space-y-2"
            style={{
              backgroundColor: '#26201D',
              border: '1px solid #3C2A21',
              minWidth: '200px',
            }}
          >
            <h4 className="text-sm font-semibold mb-2" style={{ color: '#E7DEC8' }}>
              Connection Galaxy
            </h4>
            <div className="space-y-2 text-xs" style={{ color: '#ADA29D' }}>
              <div className="flex items-start gap-2">
                <div className="w-3 h-3 rounded-full mt-0.5" style={{ backgroundColor: '#14B8A6' }} />
                <div>
                  <strong style={{ color: '#E7DEC8' }}>Center (You):</strong> You are at the center of your relationship network
                </div>
              </div>
              <div className="flex items-start gap-2">
                <div className="w-3 h-3 rounded-full mt-0.5" style={{ backgroundColor: '#14B8A6', opacity: 0.6 }} />
                <div>
                  <strong style={{ color: '#E7DEC8' }}>Distance:</strong> Closer = stronger connection (higher rapport score)
                </div>
              </div>
              <div className="flex items-start gap-2">
                <div className="w-3 h-3 rounded-full mt-0.5" style={{ backgroundColor: '#14B8A6', opacity: 0.3 }} />
                <div>
                  <strong style={{ color: '#E7DEC8' }}>Glow:</strong> Brighter = higher energy level in conversations
                </div>
              </div>
              <div className="flex items-start gap-2">
                <div className="w-1 h-4 mt-0.5" style={{ backgroundColor: '#14B8A6' }} />
                <div>
                  <strong style={{ color: '#E7DEC8' }}>Lines:</strong> Connect each person to you. Solid = strong, dashed = developing
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}

