import { useState } from 'react';
import { pinchRatio } from './geometry';
import type { Hand } from './engine';

export function GuidedCalibration({ sample, chooseHand, applyPinch }: {
  sample: () => { hand: Hand; aspect: number } | undefined;
  chooseHand: (side: string) => void;
  applyPinch: (value: number) => void;
}) {
  const [step, setStep] = useState<'neutral' | 'pinch' | 'done'>('neutral');
  const [neutral, setNeutral] = useState<{ ratio: number; side: string }>();
  const [feedback, setFeedback] = useState('');
  function capture() {
    const data = sample();
    if (!data || data.hand.sideScore < .7) { setFeedback('Show one clearly visible hand.'); return; }
    const ratio = pinchRatio(data.hand.points, data.aspect);
    if (!Number.isFinite(ratio)) { setFeedback('Keep your entire hand in the camera view.'); return; }
    if (step === 'neutral') {
      if (ratio < .36) { setFeedback('Separate your thumb and index finger and try again.'); return; }
      setNeutral({ ratio, side: data.hand.side });
      setStep('pinch');
      setFeedback('Neutral pose captured. Bring your thumb and index finger together.');
      return;
    }
    if (!neutral || data.hand.side !== neutral.side || ratio > neutral.ratio * .65) {
      setFeedback('Use the same hand and close the pinch further.'); return;
    }
    chooseHand(neutral.side);
    applyPinch(Math.max(.1, Math.min(.5, (neutral.ratio / 1.35 + ratio) / 2)));
    setStep('done');
    setFeedback('Calibration captured. Restart the camera to apply the pinch threshold.');
  }
  return <div>
    <h3>Guided hand calibration</h3>
    <p className="hint">{step === 'neutral' ? 'Hold your preferred hand in a relaxed pose with thumb and index finger separated.' :
      step === 'pinch' ? 'Touch thumb to index finger and hold steady.' : 'Save your calibration to use it again.'}</p>
    <button onClick={capture} disabled={step === 'done'}>{step === 'neutral' ? 'Capture neutral pose' : 'Capture pinch'}</button>
    {step !== 'neutral' && <button onClick={() => { setStep('neutral'); setNeutral(undefined); setFeedback(''); }}>Start over</button>}
    <p role="status">{feedback}</p>
  </div>;
}
