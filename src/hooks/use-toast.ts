'use client';

import { useState, useCallback } from 'react';
import { Toast, ToastType } from '@/components/ui/toast';

export function useToast() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    // #region agent log
    fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'use-toast.ts:8',message:'showToast called',data:{message,type},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'E'})}).catch(()=>{});
    // #endregion
    const id = Math.random().toString(36).substring(2, 9);
    const newToast: Toast = { id, message, type };
    
    setToasts((prev) => {
      const updated = [...prev, newToast];
      // #region agent log
      fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'use-toast.ts:14',message:'toast state updated',data:{newToastId:id,prevLength:prev.length,newLength:updated.length},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'E'})}).catch(()=>{});
      // #endregion
      return updated;
    });
    
    return id;
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const success = useCallback((message: string) => showToast(message, 'success'), [showToast]);
  const error = useCallback((message: string) => showToast(message, 'error'), [showToast]);
  const info = useCallback((message: string) => showToast(message, 'info'), [showToast]);

  return {
    toasts,
    success,
    error,
    info,
    removeToast,
  };
}

