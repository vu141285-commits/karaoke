import { useCallback, useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    YT?: {
      Player: new (elementId: string, config: YTPlayerConfig) => YTPlayerInstance;
      PlayerState: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerConfig {
  width?: string | number;
  height?: string | number;
  videoId?: string;
  playerVars?: Record<string, string | number>;
  events?: {
    onReady?: () => void;
    onStateChange?: (e: { data: number }) => void;
    onError?: (e: { data: number }) => void;
  };
}

interface YTPlayerInstance {
  loadVideoById: (videoId: string, startSeconds?: number) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (vol: number) => void;
  getVolume: () => number;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setPlaybackRate: (rate: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

let apiLoadPromise: Promise<void> | null = null;

function loadYouTubeIframeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (apiLoadPromise) return apiLoadPromise;
  apiLoadPromise = new Promise<void>((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve();
    };
    if (!document.getElementById("yt-iframe-api-script")) {
      const script = document.createElement("script");
      script.id = "yt-iframe-api-script";
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      document.head.appendChild(script);
    }
  });
  return apiLoadPromise;
}

export interface PlayerCallbacks {
  onEnded: () => void;
  onError: (code: number) => void;
  onTimeTick?: (currentTime: number, duration: number) => void;
}

export function useYouTubePlayer(elementId: string, initialVolume: number, initialRate: number, callbacks: PlayerCallbacks) {
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const readyRef = useRef(false);
  const pendingVideoRef = useRef<string | null>(null);
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;

  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolumeState] = useState(initialVolume);
  const [rate, setRateState] = useState(initialRate);

  useEffect(() => {
    let mounted = true;
    loadYouTubeIframeApi().then(() => {
      if (!mounted || !window.YT) return;
      const el = document.getElementById(elementId);
      if (!el) return;

      const player = new window.YT.Player(elementId, {
        width: "100%",
        height: "100%",
        playerVars: {
          autoplay: 1,
          controls: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          enablejsapi: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            if (!mounted) return;
            readyRef.current = true;
            setIsReady(true);
            try {
              player.setVolume(volume);
              player.setPlaybackRate(rate);
            } catch {
              // ignore
            }
            if (pendingVideoRef.current) {
              const vid = pendingVideoRef.current;
              pendingVideoRef.current = null;
              player.loadVideoById(vid, 0);
            }
          },
          onStateChange: (e) => {
            if (!mounted || !window.YT) return;
            const st = e.data;
            setIsPlaying(st === window.YT.PlayerState.PLAYING);
            setIsBuffering(st === window.YT.PlayerState.BUFFERING);
            if (st === window.YT.PlayerState.ENDED) {
              callbacksRef.current.onEnded();
            }
            if (st === window.YT.PlayerState.PLAYING) {
              try {
                const dur = player.getDuration();
                if (Number.isFinite(dur) && dur > 0) setDuration(dur);
              } catch {
                // ignore
              }
            }
          },
          onError: (e) => {
            if (!mounted) return;
            setIsPlaying(false);
            setIsBuffering(false);
            callbacksRef.current.onError(e.data);
          },
        },
      });
      playerRef.current = player;
    });

    return () => {
      mounted = false;
      readyRef.current = false;
      try {
        playerRef.current?.destroy();
      } catch {
        // ignore
      }
      playerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elementId]);

  // Poll time smoothly while ready
  useEffect(() => {
    const id = window.setInterval(() => {
      const p = playerRef.current;
      if (!p || !readyRef.current) return;
      try {
        const t = p.getCurrentTime();
        const d = p.getDuration();
        if (Number.isFinite(t)) setCurrentTime(t);
        if (Number.isFinite(d) && d > 0) setDuration(d);
        callbacksRef.current.onTimeTick?.(t, d);
      } catch {
        // ignore
      }
    }, 350);
    return () => window.clearInterval(id);
  }, []);

  const loadVideo = useCallback((videoId: string) => {
    setCurrentTime(0);
    setDuration(0);
    setIsBuffering(true);
    if (playerRef.current && readyRef.current) {
      try {
        playerRef.current.loadVideoById(videoId, 0);
      } catch {
        pendingVideoRef.current = videoId;
      }
    } else {
      pendingVideoRef.current = videoId;
    }
  }, []);

  const play = useCallback(() => {
    try {
      playerRef.current?.playVideo();
    } catch {
      // ignore
    }
  }, []);

  const pause = useCallback(() => {
    try {
      playerRef.current?.pauseVideo();
    } catch {
      // ignore
    }
  }, []);

  const togglePlay = useCallback(() => {
    if (isPlaying) pause();
    else play();
  }, [isPlaying, play, pause]);

  const seekTo = useCallback((seconds: number) => {
    try {
      playerRef.current?.seekTo(seconds, true);
      setCurrentTime(seconds);
    } catch {
      // ignore
    }
  }, []);

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(vol)));
    setVolumeState(clamped);
    if (clamped > 0 && muted) {
      setMuted(false);
      try {
        playerRef.current?.unMute();
      } catch {
        // ignore
      }
    }
    try {
      playerRef.current?.setVolume(clamped);
    } catch {
      // ignore
    }
  }, [muted]);

  const toggleMute = useCallback(() => {
    const p = playerRef.current;
    if (!p || !readyRef.current) {
      setMuted((m) => !m);
      return;
    }
    try {
      if (muted) {
        p.unMute();
        setMuted(false);
      } else {
        p.mute();
        setMuted(true);
      }
    } catch {
      // ignore
    }
  }, [muted]);

  const setPlaybackRate = useCallback((newRate: number) => {
    setRateState(newRate);
    try {
      playerRef.current?.setPlaybackRate(newRate);
    } catch {
      // ignore
    }
  }, []);

  return {
    isReady,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    muted,
    volume,
    rate,
    loadVideo,
    play,
    pause,
    togglePlay,
    seekTo,
    setVolume,
    toggleMute,
    setPlaybackRate,
  };
}
