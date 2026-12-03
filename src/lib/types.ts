export interface Msg {
  id: string
  ts: number
  sender: string
  text: string
  system?: boolean
  media?: boolean
  edited?: boolean
  replyTo?: string
  replyConf?: number
  sourceId?: string
  sourceName?: string
  originalSender?: string
  overlapOf?: string
}

/** baseTs = file's last-modified time, used only for undated formats. */
export interface ParserPlugin {
  name: string
  detect(file: string, text: string): boolean
  parse(text: string, baseTs?: number): Msg[]
  diagnose?(text: string): ParserWarning[]
}

export interface ChatFile {
  id: string
  name: string
  text: string
  ts?: number
}

export interface SourceSummary {
  id: string
  name: string
  start?: number
  end?: number
  messages: number
  senders: string[]
  warnings: ParserWarning[]
}

export interface ParserWarning {
  line: number
  message: string
}

export interface ImportIssue {
  id: string
  name: string
  error: string
}

export interface Bookmark {
  note: string
  updatedAt: number
}

export interface TimelineMarker {
  label: string
  ts: number
  messageKey: string
  updatedAt: number
}

export interface SavedChat {
  id: string
  name: string
  files: ChatFile[]
  identities: Record<string, string>
  savedAt: number
}
