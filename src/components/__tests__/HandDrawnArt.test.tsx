import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  DoodleBadge,
  PaperConfetti,
  PencilFrame,
  SketchWireConnector,
  TinCanMascot,
  type DoodleBadgeKind,
  type MascotMood,
} from '../art';

describe('Hand-drawn SVG art components', () => {
  it.each<MascotMood>(['idle', 'thinking', 'celebrating', 'oops'])(
    'renders TinCanMascot SVG cleanly for mood "%s"',
    (mood) => {
      render(<TinCanMascot mood={mood} size="md" />);
      const svg = screen.getByTestId('tin-can-mascot');
      expect(svg.tagName.toLowerCase()).toBe('svg');
      expect(svg).toHaveAttribute('data-mood', mood);
      expect(svg.querySelectorAll('path').length).toBeGreaterThan(4);
    },
  );

  it('renders SketchWireConnector for both vertical and horizontal variants', () => {
    const { rerender } = render(<SketchWireConnector variant="vertical" accent="coral" />);
    let wire = screen.getByTestId('sketch-wire');
    expect(wire.tagName.toLowerCase()).toBe('svg');
    expect(wire).toHaveAttribute('data-variant', 'vertical');
    expect(wire.querySelectorAll('path').length).toBeGreaterThan(2);

    rerender(<SketchWireConnector variant="horizontal" accent="mint" />);
    wire = screen.getByTestId('sketch-wire');
    expect(wire).toHaveAttribute('data-variant', 'horizontal');
    expect(wire.querySelectorAll('path').length).toBeGreaterThan(2);
  });

  it('renders PencilFrame with hand-drawn SVG borders, children, and caption', () => {
    render(
      <PencilFrame accent="periwinkle" caption="Step 1">
        <p>Inside sketchbook frame</p>
      </PencilFrame>,
    );

    const frame = screen.getByTestId('pencil-frame');
    expect(frame).toBeInTheDocument();
    expect(screen.getByText('Inside sketchbook frame')).toBeInTheDocument();
    expect(screen.getByText('Step 1')).toBeInTheDocument();
    expect(frame.querySelectorAll('svg').length).toBe(3);
  });

  it.each<DoodleBadgeKind>([
    'image',
    'text',
    'web_snapshot',
    'twist',
    'solo',
    'team',
    'crown',
  ])('renders DoodleBadge SVG for kind "%s" with optional label', (kind) => {
    const { rerender } = render(<DoodleBadge kind={kind} />);
    let badge = screen.getByTestId(`doodle-badge-${kind}`);
    expect(badge.querySelector('svg')).not.toBeNull();

    rerender(<DoodleBadge kind={kind} label={`Label-${kind}`} size="lg" />);
    badge = screen.getByTestId(`doodle-badge-${kind}`);
    expect(screen.getByText(`Label-${kind}`)).toBeInTheDocument();
    expect(badge.querySelector('svg')).not.toBeNull();
  });

  it('renders PaperConfetti SVGs when active and nothing when inactive', () => {
    const { rerender } = render(<PaperConfetti active />);
    const confetti = screen.getByTestId('paper-confetti');
    expect(confetti.querySelectorAll('svg').length).toBe(10);

    rerender(<PaperConfetti active={false} />);
    expect(screen.queryByTestId('paper-confetti')).not.toBeInTheDocument();
  });
});
