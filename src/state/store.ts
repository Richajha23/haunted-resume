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
export type Rescue = 'trapped' | 'freed' | 'saved'
export type Notice = { id: number; text: string; sub?: string } | null

type State = {
  phase: Phase
  settings: Settings
  discovered: number[]
  /** rooms 1–7 whose memory has been read; each one breaks a seal on Richa */
  seals: number[]
  rescue: Rescue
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
  /** the filmed escape: 1 = running, 2 = the closing words are on screen */
  finale: 0 | 1 | 2
  setFinale: (v: 0 | 1 | 2) => void
  setPhase: (p: Phase) => void
  setSetting: <K extends keyof Settings>(k: K, v: Settings[K]) => void
  discover: (room: number) => void
  breakSeal: (room: number) => void
  setRescue: (r: Rescue) => void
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
let pendingNotice: { text: string; sub: string } | null = null

export const START_OBJECTIVE = 'Find Richa. Read a memory in each room to break the 7 seals.'

export const useGame = create<State>()(
  persist(
    (set, get) => ({
      phase: 'gate',
      settings: defaultSettings,
      discovered: [],
      seals: [],
      rescue: 'trapped',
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
      finale: 0,
      setFinale: (v) => set({ finale: v }),
      setPhase: (p) => set({ phase: p }),
      setSetting: (k, v) => set({ settings: { ...get().settings, [k]: v } }),
      discover: (room) => {
        const d = get().discovered
        if (d.includes(room)) return
        const next = [...d, room].sort((a, b) => a - b)
        set({ discovered: next })
        get().notify('ROOM FOUND', `${next.length} / 8 rooms explored`)
      },
      breakSeal: (room) => {
        if (room < 1 || room > 7) return
        const sl = get().seals
        if (sl.includes(room)) return
        const next = [...sl, room].sort((a, b) => a - b)
        set({ seals: next })
        const text = next.length === 7 ? 'THE LAST SEAL IS BROKEN' : 'A SEAL IS BROKEN'
        const sub = next.length === 7 ? 'Go to the big door at the end of the corridor and free Richa.' : `${next.length} / 7 seals broken. Richa is a little closer to free.`
        // while a memory is open the message would be hidden behind it, so it waits until the memory is closed
        if (get().panel) pendingNotice = { text, sub }
        else get().notify(text, sub)
      },
      setRescue: (r) => set({ rescue: r }),
      setDoor: (id, open) => set({ doors: { ...get().doors, [id]: open } }),
      openPanel: (room, item) => {
        set({ panel: { room, item } })
        get().breakSeal(room)
      },
      closePanel: () => {
        set({ panel: null })
        if (pendingNotice) {
          const n = pendingNotice
          pendingNotice = null
          setTimeout(() => get().notify(n.text, n.sub), 250)
        }
      },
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
          seals: [],
          rescue: 'trapped',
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
      partialize: (s) => ({ settings: s.settings, discovered: s.discovered, seals: s.seals, escaped: s.escaped }),
      merge: (persisted: any, current) => ({
        ...current,
        ...(persisted || {}),
        settings: { ...defaultSettings, ...(persisted?.settings || {}) },
      }),
    },
  ),
)

export const isTouch = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches
