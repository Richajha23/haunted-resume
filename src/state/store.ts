import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Phase = 'gate' | 'intro' | 'game' | 'ending' | 'pro'
export type Graphics = 'low' | 'medium' | 'high'
export type Intensity = 'low' | 'normal' | 'extreme'

export type Settings = {
  graphics: Graphics
  intensity: Intensity
  blood: boolean
  jumpScares: boolean
  chases: boolean
  sound: boolean
  volume: number
  sensitivity: number
  reducedMotion: boolean
  brightness: number
  firstPerson: boolean
  clickToMove: boolean
}

const prefersReduced = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export const defaultSettings: Settings = {
  graphics: 'medium',
  intensity: 'normal',
  blood: true,
  jumpScares: true,
  chases: true,
  sound: true,
  volume: 0.7,
  sensitivity: 1,
  reducedMotion: prefersReduced,
  brightness: 1,
  firstPerson: false,
  clickToMove: true,
}

export type Panel = { room: number; item: string } | null
export type Notice = { id: number; text: string; sub?: string } | null

type State = {
  phase: Phase
  settings: Settings
  discovered: number[]
  doors: Record<string, boolean>
  panel: Panel
  paused: boolean
  mapOpen: boolean
  settingsOpen: boolean
  flashlight: boolean
  currentRoom: number
  hint: string | null
  notice: Notice
  objective: string
  chase: boolean
  scare: string | null
  escaped: boolean
  loaded: boolean
  setPhase: (p: Phase) => void
  setSetting: <K extends keyof Settings>(k: K, v: Settings[K]) => void
  discover: (room: number) => void
  setDoor: (id: string, open: boolean) => void
  openPanel: (room: number, item: string) => void
  closePanel: () => void
  setPaused: (v: boolean) => void
  setMapOpen: (v: boolean) => void
  setSettingsOpen: (v: boolean) => void
  toggleFlashlight: (v?: boolean) => void
  setCurrentRoom: (r: number) => void
  setHint: (h: string | null) => void
  notify: (text: string, sub?: string) => void
  setObjective: (o: string) => void
  setChase: (v: boolean) => void
  setScare: (v: string | null) => void
  setEscaped: (v: boolean) => void
  setLoaded: (v: boolean) => void
  restart: () => void
}

let noticeId = 1
export const START_OBJECTIVE = 'Discover your story. Survive the mansion. Find the exit.'

export const useGame = create<State>()(
  persist(
    (set, get) => ({
      phase: 'gate',
      settings: defaultSettings,
      discovered: [],
      doors: {},
      panel: null,
      paused: false,
      mapOpen: false,
      settingsOpen: false,
      flashlight: false,
      currentRoom: 0,
      hint: null,
      notice: null,
      objective: START_OBJECTIVE,
      chase: false,
      scare: null,
      escaped: false,
      loaded: false,
      setPhase: (p) => set({ phase: p }),
      setSetting: (k, v) => set({ settings: { ...get().settings, [k]: v } }),
      discover: (room) => {
        const d = get().discovered
        if (d.includes(room)) return
        const next = [...d, room].sort((a, b) => a - b)
        set({ discovered: next })
        get().notify('NEW MEMORY UNLOCKED', `${next.length} / 8 memories recovered`)
      },
      setDoor: (id, open) => set({ doors: { ...get().doors, [id]: open } }),
      openPanel: (room, item) => set({ panel: { room, item } }),
      closePanel: () => set({ panel: null }),
      setPaused: (v) => set({ paused: v }),
      setMapOpen: (v) => set({ mapOpen: v }),
      setSettingsOpen: (v) => set({ settingsOpen: v }),
      toggleFlashlight: (v) => set({ flashlight: v ?? !get().flashlight }),
      setCurrentRoom: (r) => {
        if (get().currentRoom !== r) set({ currentRoom: r })
      },
      setHint: (h) => {
        if (get().hint !== h) set({ hint: h })
      },
      notify: (text, sub) => set({ notice: { id: noticeId++, text, sub } }),
      setObjective: (o) => set({ objective: o }),
      setChase: (v) => {
        if (get().chase !== v) set({ chase: v })
      },
      setScare: (v) => set({ scare: v }),
      setEscaped: (v) => set({ escaped: v }),
      setLoaded: (v) => set({ loaded: v }),
      restart: () =>
        set({
          discovered: [],
          doors: {},
          panel: null,
          paused: false,
          mapOpen: false,
          flashlight: false,
          chase: false,
          scare: null,
          escaped: false,
          currentRoom: 0,
          objective: START_OBJECTIVE,
        }),
    }),
    {
      name: 'haunted-resume-v1',
      partialize: (s) => ({ settings: s.settings, discovered: s.discovered, escaped: s.escaped }),
      merge: (persisted: any, current) => ({
        ...current,
        ...(persisted || {}),
        settings: { ...defaultSettings, ...(persisted?.settings || {}) },
      }),
    },
  ),
)

export const isTouch = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches
