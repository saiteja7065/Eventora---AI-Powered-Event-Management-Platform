'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import jsQR from 'jsqr';
import { AlertTriangle, ArrowLeft, Camera, CameraOff, CheckCircle, Loader2, XCircle } from 'lucide-react';
import AppHeader from '@/components/layout/AppHeader';
import { Button } from '@/components/ui/button';
import { checkInTicket, getCheckInSummary, type CheckInResponse, type CheckInSummary } from '@/lib/api-client';

type CameraState = 'off' | 'starting' | 'on' | 'blocked' | 'unavailable';

const RESULT_STYLE: Record<string, { tone: 'ok' | 'warn' | 'bad'; title: string }> = {
    checked_in: { tone: 'ok', title: 'Checked in' },
    already_checked_in: { tone: 'warn', title: 'Already checked in' },
    cancelled: { tone: 'bad', title: 'Ticket cancelled' },
    wrong_event: { tone: 'bad', title: 'Ticket for a different event' },
    not_found: { tone: 'bad', title: 'Ticket not found' },
    invalid_code: { tone: 'bad', title: 'Not an Eventora ticket' },
    error: { tone: 'bad', title: 'Couldn’t check in' },
};

const TONE_CLASSES = {
    ok: 'border-green-200 bg-green-50 text-leaf',
    warn: 'border-amber-200 bg-amber-50 text-[#8A5300]',
    bad: 'border-red-200 bg-red-50 text-danger',
};

function timeOf(value?: string | null) {
    return value ? new Date(value).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }) : '';
}

export default function CheckInPage() {
    const { id: eventId } = useParams<{ id: string }>();

    const [summary, setSummary] = useState<CheckInSummary | null>(null);
    const [loadError, setLoadError] = useState('');
    const [camera, setCamera] = useState<CameraState>('off');
    const [result, setResult] = useState<CheckInResponse | null>(null);
    const [busy, setBusy] = useState(false);
    const [manualCode, setManualCode] = useState('');

    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const loopRef = useRef<number | null>(null);
    const pausedRef = useRef(false);
    const lastCodeRef = useRef<{ code: string; at: number } | null>(null);

    const loadSummary = useCallback(async () => {
        const res = await getCheckInSummary(eventId);
        if (res.success && res.data) {
            setSummary(res.data);
            setLoadError('');
        } else {
            setLoadError(res.error || 'Couldn’t load check-in details');
        }
    }, [eventId]);

    useEffect(() => {
        loadSummary();
    }, [loadSummary]);

    const submitCode = useCallback(async (code: string) => {
        pausedRef.current = true;
        setBusy(true);
        const res = await checkInTicket(eventId, code);
        setResult(res);
        setBusy(false);
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            navigator.vibrate(res.result === 'checked_in' ? 80 : [60, 60, 60]);
        }
        if (res.result === 'checked_in') loadSummary();
        // Resume scanning shortly after showing the result
        window.setTimeout(() => {
            pausedRef.current = false;
        }, 1800);
    }, [eventId, loadSummary]);

    const stopCamera = useCallback(() => {
        if (loopRef.current) window.clearTimeout(loopRef.current);
        loopRef.current = null;
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        setCamera((c) => (c === 'on' || c === 'starting' ? 'off' : c));
    }, []);

    useEffect(() => stopCamera, [stopCamera]);

    const scanFrame = useCallback(() => {
        const video = videoRef.current;
        if (!video || !streamRef.current) return;

        if (!pausedRef.current && video.readyState === video.HAVE_ENOUGH_DATA) {
            const canvas = (canvasRef.current ??= document.createElement('canvas'));
            // Downscale large frames: faster decoding, same accuracy for a ticket held up close
            const scale = Math.min(1, 640 / video.videoWidth);
            canvas.width = Math.round(video.videoWidth * scale);
            canvas.height = Math.round(video.videoHeight * scale);
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const found = jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' });
                if (found?.data) {
                    const last = lastCodeRef.current;
                    const now = Date.now();
                    // Ignore the same ticket held in front of the camera for a few seconds
                    if (!last || last.code !== found.data || now - last.at > 4000) {
                        lastCodeRef.current = { code: found.data, at: now };
                        submitCode(found.data);
                    }
                }
            }
        }
        loopRef.current = window.setTimeout(scanFrame, 200);
    }, [submitCode]);

    const startCamera = async () => {
        if (!navigator.mediaDevices?.getUserMedia) {
            setCamera('unavailable');
            return;
        }
        setCamera('starting');
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: 'environment' } },
                audio: false,
            });
            streamRef.current = stream;
            const video = videoRef.current!;
            video.srcObject = stream;
            await video.play();
            setCamera('on');
            scanFrame();
        } catch (error) {
            const name = (error as DOMException)?.name;
            setCamera(name === 'NotAllowedError' || name === 'SecurityError' ? 'blocked' : 'unavailable');
        }
    };

    const submitManual = (e: React.FormEvent) => {
        e.preventDefault();
        if (!manualCode.trim() || busy) return;
        submitCode(manualCode.trim());
        setManualCode('');
    };

    const style = result ? RESULT_STYLE[result.result] ?? RESULT_STYLE.error : null;
    const percent = summary && summary.registered ? Math.round((summary.checkedIn / summary.registered) * 100) : 0;

    return (
        <div className="min-h-screen bg-page">
            <AppHeader />

            <main className="max-w-[1000px] mx-auto px-6 pt-7 pb-20">
                <Link href={`/events/${eventId}`} className="inline-flex items-center gap-1.5 min-h-11 text-[15px] text-slate hover:text-ink">
                    <ArrowLeft aria-hidden="true" className="w-4 h-4" />
                    Back to event
                </Link>

                <h1 className="mt-2 text-[34px] sm:text-[44px] leading-[1.1] font-bold tracking-[-0.025em]">Check-in</h1>
                {summary && <p className="mt-2 text-[17px] text-slate">{summary.event.title}</p>}

                {loadError ? (
                    <div role="alert" className="mt-8 rounded-xl border border-line bg-white p-8 text-center">
                        <p className="text-danger font-semibold">{loadError}</p>
                        <p className="text-slate mt-2">Only the event’s organizer can check people in.</p>
                    </div>
                ) : (
                    <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] items-start">
                        {/* Scanner */}
                        <section aria-label="Scanner" className="rounded-2xl border border-line bg-white p-5">
                            <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-ink">
                                <video
                                    ref={videoRef}
                                    muted
                                    playsInline
                                    aria-label="Camera preview"
                                    className={`absolute inset-0 w-full h-full object-cover ${camera === 'on' ? '' : 'hidden'}`}
                                />
                                {camera === 'on' && (
                                    <div aria-hidden="true" className="absolute inset-[18%] border-[3px] border-marigold rounded-2xl" />
                                )}
                                {camera !== 'on' && (
                                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center text-white">
                                        {camera === 'blocked' ? (
                                            <>
                                                <CameraOff aria-hidden="true" className="w-10 h-10" />
                                                <p className="max-w-[34ch]">Camera access is blocked. Allow it for this site in your browser settings, or enter ticket numbers below.</p>
                                            </>
                                        ) : camera === 'unavailable' ? (
                                            <>
                                                <CameraOff aria-hidden="true" className="w-10 h-10" />
                                                <p className="max-w-[34ch]">No camera available on this device. Enter ticket numbers below instead.</p>
                                            </>
                                        ) : (
                                            <>
                                                <Camera aria-hidden="true" className="w-10 h-10" />
                                                <Button variant="accent" size="lg" onClick={startCamera} disabled={camera === 'starting'}>
                                                    {camera === 'starting' ? 'Starting camera…' : 'Start scanning'}
                                                </Button>
                                            </>
                                        )}
                                    </div>
                                )}
                            </div>

                            {camera === 'on' && (
                                <div className="mt-3 flex items-center justify-between gap-3">
                                    <p className="text-sm text-slate">Hold the ticket’s QR code inside the frame.</p>
                                    <Button variant="outline" size="sm" onClick={stopCamera}>Stop camera</Button>
                                </div>
                            )}

                            {/* Result */}
                            <div aria-live="assertive" className="mt-4 min-h-[88px]">
                                {busy && (
                                    <p className="flex items-center gap-2 text-slate"><Loader2 className="w-4 h-4 animate-spin" /> Checking ticket…</p>
                                )}
                                {!busy && result && style && (
                                    <div className={`rounded-xl border px-4 py-3 ${TONE_CLASSES[style.tone]}`}>
                                        <p className="flex items-center gap-2 text-lg font-bold">
                                            {style.tone === 'ok' ? <CheckCircle aria-hidden="true" className="w-5 h-5" />
                                                : style.tone === 'warn' ? <AlertTriangle aria-hidden="true" className="w-5 h-5" />
                                                    : <XCircle aria-hidden="true" className="w-5 h-5" />}
                                            {style.title}
                                        </p>
                                        {result.attendee ? (
                                            <p className="mt-1 text-ink">
                                                <span className="font-semibold">{result.attendee.name}</span>
                                                <span className="text-slate">, {result.attendee.ticketNumber}</span>
                                                {result.result === 'already_checked_in' && result.attendee.checkedInAt && (
                                                    <span className="text-slate">, at {timeOf(result.attendee.checkedInAt)}</span>
                                                )}
                                            </p>
                                        ) : (
                                            result.error && <p className="mt-1 text-ink">{result.error}</p>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Manual entry */}
                            <form onSubmit={submitManual} className="mt-2 flex flex-wrap items-end gap-3 border-t border-line pt-4">
                                <label className="flex-[1_1_220px]">
                                    <span className="block text-sm font-medium mb-1.5">Ticket number</span>
                                    <input
                                        value={manualCode}
                                        onChange={(e) => setManualCode(e.target.value)}
                                        placeholder="EVT-7K2M-9QXD"
                                        autoComplete="off"
                                        autoCapitalize="characters"
                                        spellCheck={false}
                                        className="h-11 w-full rounded-lg border border-line px-3 uppercase tabular tracking-wide focus:outline-none focus:border-ink"
                                    />
                                </label>
                                <Button type="submit" disabled={!manualCode.trim() || busy}>Check in</Button>
                            </form>
                        </section>

                        {/* Counts */}
                        <aside aria-label="Check-in progress" className="rounded-2xl border border-line bg-white p-5">
                            {summary ? (
                                <>
                                    <p className="text-sm text-slate">Checked in</p>
                                    <p className="text-[34px] font-bold tabular leading-tight">
                                        {summary.checkedIn} <span className="text-xl font-normal text-slate">of {summary.registered}</span>
                                    </p>
                                    <div className="h-2 bg-mist rounded-full mt-3 overflow-hidden" aria-hidden="true">
                                        <div className="h-full bg-leaf" style={{ width: `${percent}%` }} />
                                    </div>

                                    <h2 className="mt-6 mb-2 font-bold">Latest</h2>
                                    {summary.recent.length === 0 ? (
                                        <p className="text-sm text-slate">No one has checked in yet.</p>
                                    ) : (
                                        <ul className="divide-y divide-line">
                                            {summary.recent.map((r) => (
                                                <li key={r.ticketNumber} className="py-2.5 flex justify-between gap-3 text-sm">
                                                    <span className="font-medium truncate">{r.attendeeName}</span>
                                                    <span className="text-slate tabular shrink-0">{timeOf(r.checkedInAt)}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </>
                            ) : (
                                <p className="flex items-center gap-2 text-slate"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</p>
                            )}
                        </aside>
                    </div>
                )}
            </main>
        </div>
    );
}
