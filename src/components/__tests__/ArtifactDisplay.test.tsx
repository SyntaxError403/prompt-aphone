import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ArtifactDisplay } from '../artifacts/ArtifactDisplay';
import type { TwistCard } from '../../types/game';

describe('ArtifactDisplay', () => {
  it('renders image artifact card with provided artifactUrl', () => {
    render(
      <ArtifactDisplay
        medium="image"
        status="ready"
        artifactUrl="https://example.supabase.co/storage/v1/object/public/artifacts/r/c/0.jpg"
      />,
    );

    const card = screen.getByTestId('image-artifact-card');
    expect(card).toBeInTheDocument();
    const img = screen.getByRole('img');
    expect(img).toHaveAttribute(
      'src',
      'https://example.supabase.co/storage/v1/object/public/artifacts/r/c/0.jpg',
    );
  });

  it('renders text artifact card with artifactText content', () => {
    render(
      <ArtifactDisplay
        medium="text"
        status="ready"
        artifactText="A neon flamingo hummed a jazz tune inside a brass submarine."
      />,
    );

    expect(screen.getByTestId('text-artifact-card')).toBeInTheDocument();
    expect(
      screen.getByText('A neon flamingo hummed a jazz tune inside a brass submarine.'),
    ).toBeInTheDocument();
  });

  it('renders web_snapshot in a strictly sandboxed iframe without allow-same-origin and with sanitized srcDoc', () => {
    const rawHtml =
      '<html><head><script src="https://evil.test/x.js"></script></head><body><h1>Ticket</h1><script>fetch("https://evil.test")</script></body></html>';

    render(
      <ArtifactDisplay
        medium="web_snapshot"
        status="ready"
        artifactHtml={rawHtml}
      />,
    );

    expect(screen.getByTestId('web-snapshot-frame')).toBeInTheDocument();
    const iframe = screen.getByTitle('Mini Web Snapshot');
    expect(iframe.tagName).toBe('IFRAME');
    expect(iframe).toHaveAttribute('sandbox', 'allow-scripts');
    expect(iframe.getAttribute('sandbox')).not.toContain('allow-same-origin');

    const srcdoc = iframe.getAttribute('srcdoc') ?? '';
    expect(srcdoc).toContain('http-equiv="Content-Security-Policy"');
    expect(srcdoc).not.toMatch(/<script\b[^>]*\bsrc\s*=/i);
    expect(srcdoc).not.toMatch(/\bfetch\s*\(/i);
  });

  it('renders loading UI for pending and generating statuses', () => {
    const { rerender } = render(
      <ArtifactDisplay medium="image" status="pending" />,
    );
    expect(screen.getByTestId('artifact-loading')).toBeInTheDocument();
    expect(screen.getByText(/Signal queued on the telephone wire/i)).toBeInTheDocument();

    rerender(<ArtifactDisplay medium="web_snapshot" status="generating" />);
    expect(screen.getByTestId('artifact-loading')).toBeInTheDocument();
    expect(screen.getByText(/Tuning the tin-can wire with Gemini/i)).toBeInTheDocument();
  });

  it('renders failed state with Retry Signal button and invokes onRetry', () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <ArtifactDisplay
        medium="text"
        status="failed"
        onRetry={onRetry}
      />,
    );

    expect(screen.getByTestId('artifact-failed')).toBeInTheDocument();
    const retryBtn = screen.getByRole('button', { name: /Retry Signal/i });
    fireEvent.click(retryBtn);
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <ArtifactDisplay
        medium="text"
        status="failed"
        onRetry={onRetry}
        isRetrying
      />,
    );
    expect(screen.getByRole('button', { name: /Retrying Signal/i })).toBeDisabled();
  });

  it('shows blind_peek static curtain and clears it via Peek / Clear Static callback', () => {
    const onClearStatic = vi.fn();
    const blindPeekTwist: TwistCard = {
      id: 'blind_peek',
      label: 'Tin-Can Static',
      description: 'Static overlay active',
      appliesTo: 'guess',
    };

    render(
      <ArtifactDisplay
        medium="text"
        status="ready"
        artifactText="Hidden sketch note"
        twistApplied={blindPeekTwist}
        onClearStatic={onClearStatic}
      />,
    );

    expect(screen.getByTestId('blind-peek-curtain')).toBeInTheDocument();
    const clearBtn = screen.getByRole('button', { name: /Peek \/ Clear Static/i });
    fireEvent.click(clearBtn);

    expect(onClearStatic).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('blind-peek-curtain')).not.toBeInTheDocument();
    expect(screen.getByTestId('text-artifact-card')).toBeInTheDocument();
  });
});
