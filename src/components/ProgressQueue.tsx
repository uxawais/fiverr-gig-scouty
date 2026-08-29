'use client';

import { useEffect, useRef, useState } from 'react';
import { apiPost } from '@/lib/client-api';
import type { AnalyzeResultItem } from '@/lib/types';
import { Badge } from './ui';

export interface QueueTask {
  url: string;
  label?: string;
  status: 'pending' | 'running' | 'done' | 'updated' | 'cached' | 'error';
  error?: string;
  gigId?: string;
}

export function ProgressQueue({
  urls,
  force = false,
  onComplete,
  onCancel,
}: {
  urls: string[];
  force?: boolean;
  onComplete?: (results: AnalyzeResultItem[]) => void;
  onCancel?: () => void;
}) {
  const [tasks, setTasks] = useState<QueueTask[]>(() =>
    urls.map((url) => ({ url, status: 'pending' }))
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isRunning, setIsRunning] = useState(true);
  const cancelledRef = useRef(false);
  const resultsRef = useRef<AnalyzeResultItem[]>([]);

  useEffect(() => {
    let unmounted = false;

    async function processQueue() {
      for (let i = 0; i < urls.length; i++) {
        if (cancelledRef.current || unmounted) break;

        setCurrentIndex(i);
        setTasks((prev) =>
          prev.map((t, idx) => (idx === i ? { ...t, status: 'running' } : t))
        );

        try {
          const res = await apiPost<{ results: AnalyzeResultItem[] }>('/api/analyze', {
            urls: [urls[i]],
            force,
          });

          const result = res.results[0];
          resultsRef.current.push(result);

          setTasks((prev) =>
            prev.map((t, idx) => {
              if (idx !== i) return t;
              if (result.status === 'error') {
                return { ...t, status: 'error', error: result.error };
              }
              return {
                ...t,
                status: result.status === 'cached' ? 'cached' : result.status === 'updated' ? 'updated' : 'done',
                gigId: result.gigId,
              };
            })
          );
        } catch (err) {
          const errorMsg = err instanceof Error ? err.message : 'Processing failed';
          resultsRef.current.push({
            url: urls[i],
            status: 'error',
            error: errorMsg,
          });
          setTasks((prev) =>
            prev.map((t, idx) =>
              idx === i ? { ...t, status: 'error', error: errorMsg } : t
            )
          );
        }
      }

      if (!unmounted && !cancelledRef.current) {
        setIsRunning(false);
        onComplete?.(resultsRef.current);
      }
    }

    processQueue();

    return () => {
      unmounted = true;
    };
  }, [urls, force, onComplete]);

  const completedCount = tasks.filter((t) =>
    ['done', 'updated', 'cached', 'error'].includes(t.status)
  ).length;
  const progressPercent = urls.length > 0 ? (completedCount / urls.length) * 100 : 0;

  function handleCancel() {
    cancelledRef.current = true;
    setIsRunning(false);
    onCancel?.();
  }

  return (
    <div className="panel" style={{ marginTop: 'var(--space-md)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-sm)' }}>
        <h3 className="panel-title" style={{ marginBottom: 0 }}>
          {isRunning ? 'Processing Queue' : 'Queue Complete'}
        </h3>
        <span className="muted mono">
          {completedCount} of {urls.length} completed
        </span>
      </div>

      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${progressPercent}%` }} />
      </div>

      <div style={{ maxHeight: '200px', overflowY: 'auto', marginTop: 'var(--space-sm)' }}>
        {tasks.map((task, i) => (
          <div
            key={task.url}
            className={`queue-item ${task.status === 'error' ? 'failed' : task.status !== 'pending' ? 'done' : ''}`}
            style={{
              padding: 'var(--space-xs) 0',
              borderBottom: '1px solid var(--border-muted)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 'var(--space-sm)',
            }}
          >
            <span
              style={{
                textOverflow: 'ellipsis',
                overflow: 'hidden',
                whiteSpace: 'nowrap',
                maxWidth: '70%',
                fontSize: '0.8125rem',
              }}
            >
              {task.url}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
              {task.status === 'running' && (
                <span className="muted" style={{ animation: 'skeleton-pulse 1s infinite' }}>
                  fetching…
                </span>
              )}
              {task.status === 'pending' && <span className="muted">queued</span>}
              {task.status === 'cached' && <Badge tone="neutral">cached</Badge>}
              {task.status === 'done' && <Badge tone="green">fresh</Badge>}
              {task.status === 'updated' && <Badge tone="amber">updated</Badge>}
              {task.status === 'error' && (
                <Badge tone="red" title={task.error}>
                  failed
                </Badge>
              )}
              {task.gigId && (
                <a href={`/gigs/${task.gigId}`} className="btn" style={{ padding: '1px 6px', fontSize: '0.75rem' }}>
                  View
                </a>
              )}
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'var(--space-md)' }}>
        {isRunning ? (
          <button type="button" className="btn btn-danger" onClick={handleCancel}>
            Stop
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={() => onComplete?.(resultsRef.current)}>
            Done
          </button>
        )}
      </div>
    </div>
  );
}
