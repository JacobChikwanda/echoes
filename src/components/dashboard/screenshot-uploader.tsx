'use client';

import { useState, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Upload, X, GripVertical, Image as ImageIcon, Loader2 } from 'lucide-react';

interface ScreenshotFile {
  id: string;
  file: File;
  preview: string;
  order: number;
}

interface ScreenshotUploaderProps {
  onScreenshotsReady: (files: File[]) => void;
  maxFiles?: number;
  isProcessing?: boolean;
}

function SortableScreenshotItem({ item, onRemove }: { item: ScreenshotFile; onRemove: (id: string) => void }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <motion.div
      ref={setNodeRef}
      style={style}
      className="relative group"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <div
        className="flex items-center gap-3 p-3 rounded-lg border"
        style={{
          backgroundColor: '#3C2A21',
          borderColor: '#3D2A1F',
        }}
      >
        {/* Drag Handle */}
        <div
          {...attributes}
          {...listeners}
          className="cursor-grab active:cursor-grabbing p-1 hover:bg-[#1A120B] rounded transition-colors"
          style={{ color: '#ADA29D' }}
        >
          <GripVertical className="h-5 w-5" />
        </div>

        {/* Order Number */}
        <div
          className="flex items-center justify-center w-8 h-8 rounded-full text-xs font-semibold flex-shrink-0"
          style={{
            backgroundColor: '#14B8A6',
            color: '#1A120B',
          }}
        >
          {item.order}
        </div>

        {/* Preview */}
        <div className="flex-shrink-0">
          <img
            src={item.preview}
            alt={`Screenshot ${item.order}`}
            className="w-16 h-16 object-cover rounded"
          />
        </div>

        {/* File Info */}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium truncate" style={{ color: '#E7DEC8' }}>
            {item.file.name}
          </p>
          <p className="text-xs" style={{ color: '#ADA29D' }}>
            {(item.file.size / 1024 / 1024).toFixed(2)} MB
          </p>
        </div>

        {/* Remove Button */}
        <button
          onClick={() => onRemove(item.id)}
          className="p-1.5 hover:bg-[#1A120B] rounded transition-colors opacity-0 group-hover:opacity-100"
          style={{ color: '#ADA29D' }}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </motion.div>
  );
}

export function ScreenshotUploader({
  onScreenshotsReady,
  maxFiles = 5,
  isProcessing = false,
}: ScreenshotUploaderProps) {
  const [screenshots, setScreenshots] = useState<ScreenshotFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      setScreenshots((items) => {
        const oldIndex = items.findIndex((item) => item.id === active.id);
        const newIndex = items.findIndex((item) => item.id === over.id);
        const newItems = arrayMove(items, oldIndex, newIndex);
        
        // Update order numbers
        const reordered = newItems.map((item, index) => ({
          ...item,
          order: index + 1,
        }));
        
        // Notify parent of new order
        onScreenshotsReady(reordered.map((item) => item.file));
        
        return reordered;
      });
    }
  };

  const handleFileSelect = (files: FileList | null) => {
    if (!files) return;

    const imageFiles = Array.from(files).filter((file) =>
      file.type.startsWith('image/')
    );

    const remainingSlots = maxFiles - screenshots.length;
    const filesToAdd = imageFiles.slice(0, remainingSlots);

    if (filesToAdd.length === 0) {
      if (imageFiles.length > remainingSlots) {
        alert(`You can only upload up to ${maxFiles} screenshots.`);
      }
      return;
    }

    const newScreenshots: ScreenshotFile[] = filesToAdd.map((file, index) => {
      const id = `${Date.now()}-${index}`;
      const preview = URL.createObjectURL(file);
      return {
        id,
        file,
        preview,
        order: screenshots.length + index + 1,
      };
    });

    const updated = [...screenshots, ...newScreenshots];
    setScreenshots(updated);
    onScreenshotsReady(updated.map((item) => item.file));
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    handleFileSelect(e.dataTransfer.files);
  };

  const handleRemove = (id: string) => {
    setScreenshots((items) => {
      const removed = items.find((item) => item.id === id);
      if (removed) {
        URL.revokeObjectURL(removed.preview);
      }
      
      const filtered = items.filter((item) => item.id !== id);
      const reordered = filtered.map((item, index) => ({
        ...item,
        order: index + 1,
      }));
      
      onScreenshotsReady(reordered.map((item) => item.file));
      return reordered;
    });
  };

  const canAddMore = screenshots.length < maxFiles;

  return (
    <div className="space-y-4">
      {/* Upload Area */}
      {canAddMore && !isProcessing && (
        <motion.div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          animate={{
            borderColor: isDragging ? '#14B8A6' : '#3C2A21',
            backgroundColor: isDragging ? 'rgba(20, 184, 166, 0.05)' : 'transparent',
          }}
          className="border-2 border-dashed rounded-lg p-6 transition-colors"
          style={{ borderColor: isDragging ? '#14B8A6' : '#3C2A21' }}
        >
          <div className="flex flex-col items-center justify-center text-center space-y-3">
            <ImageIcon className="h-8 w-8" style={{ color: '#14B8A6' }} />
            <div>
              <p className="text-sm font-medium mb-1" style={{ color: '#E7DEC8' }}>
                Drop screenshots here or click to upload
              </p>
              <p className="text-xs" style={{ color: '#ADA29D' }}>
                Up to {maxFiles} screenshots ({screenshots.length}/{maxFiles} uploaded)
              </p>
            </div>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 rounded-lg text-sm font-medium transition-colors"
              style={{
                backgroundColor: '#14B8A6',
                color: '#1A120B',
              }}
            >
              Select Screenshots
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => handleFileSelect(e.target.files)}
              className="hidden"
            />
          </div>
        </motion.div>
      )}

      {/* Processing State */}
      {isProcessing && (
        <div className="flex items-center justify-center gap-3 p-6 rounded-lg" style={{ backgroundColor: '#3C2A21' }}>
          <Loader2 className="h-5 w-5 animate-spin" style={{ color: '#14B8A6' }} />
          <p className="text-sm" style={{ color: '#E7DEC8' }}>
            Extracting messages from screenshots...
          </p>
        </div>
      )}

      {/* Screenshot List */}
      {screenshots.length > 0 && !isProcessing && (
        <div className="space-y-2">
          <p className="text-xs font-medium mb-2" style={{ color: '#ADA29D' }}>
            Drag to reorder screenshots (they will be processed in this order):
          </p>
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={screenshots.map((item) => item.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-2">
                {screenshots.map((item) => (
                  <SortableScreenshotItem
                    key={item.id}
                    item={item}
                    onRemove={handleRemove}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </div>
      )}
    </div>
  );
}

