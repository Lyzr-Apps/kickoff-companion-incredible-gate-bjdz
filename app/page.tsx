'use client'

import React, { useState, useRef, useEffect, useCallback } from 'react'
import { callAIAgent, uploadFiles, type AIAgentResponse } from '@/lib/aiAgent'
import { uploadAndTrainDocument } from '@/lib/ragKnowledgeBase'
import { useLyzrAgentEvents } from '@/lib/lyzrAgentEvents'
import { AgentActivityPanel } from '@/components/AgentActivityPanel'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { Progress } from '@/components/ui/progress'
import { Switch } from '@/components/ui/switch'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import {
  FiSend,
  FiPaperclip,
  FiCopy,
  FiDownload,
  FiMenu,
  FiX,
  FiCheck,
  FiCircle,
  FiLoader,
  FiFile,
  FiUploadCloud,
  FiChevronRight,
  FiChevronDown,
  FiChevronUp,
  FiAlertCircle,
  FiBookOpen,
  FiTarget,
  FiList,
  FiAward,
  FiClock,
  FiMessageSquare,
} from 'react-icons/fi'

const AGENT_ID = '699638f225f162532aae7114'
const RAG_ID = '699638cee12ce168202c672f'

// ---- TypeScript Interfaces ----

interface AgendaItemStatus {
  item_name: string
  status: 'not_started' | 'in_progress' | 'covered' | string
  notes: string
}

interface Artifact {
  artifact_type: string
  artifact_title: string
  artifact_content: string
}

interface AgentResponseData {
  response_type?: 'gap_analysis' | 'guided_walkthrough' | 'artifact' | 'progress_update' | 'general' | string
  title?: string
  content?: string
  agenda_items_status?: AgendaItemStatus[]
  readiness_score?: number
  next_steps?: string[]
  artifacts?: Artifact[]
}

interface ChatMessage {
  id: string
  role: 'user' | 'agent'
  text: string
  data?: AgentResponseData
  timestamp: string
  files?: UploadedFileInfo[]
}

interface UploadedFileInfo {
  name: string
  size: number
  status: 'uploading' | 'uploaded' | 'error'
}

// ---- Sample Data ----

const SAMPLE_MESSAGES: ChatMessage[] = [
  {
    id: 'sample-1',
    role: 'user',
    text: 'I just uploaded the project charter and SOW for the new EV charging station deployment. Can you analyze them against our kickoff agenda?',
    timestamp: '10:32 AM',
    files: [
      { name: 'Project_Charter_v2.pdf', size: 245000, status: 'uploaded' },
      { name: 'SOW_EV_Charging.docx', size: 182000, status: 'uploaded' },
    ],
  },
  {
    id: 'sample-2',
    role: 'agent',
    text: '',
    timestamp: '10:33 AM',
    data: {
      response_type: 'gap_analysis',
      title: 'Gap Analysis: EV Charging Station Deployment',
      content:
        "I've analyzed your uploaded documents against the EV kickoff agenda template. Here's what I found:\n\n## Coverage Summary\n\nYour project charter covers **project objectives**, **scope boundaries**, and **high-level timeline** well. The SOW adds good detail on **deliverables** and **acceptance criteria**.\n\n## Key Gaps Identified\n\n- **Stakeholder Map**: No formal stakeholder identification or RACI matrix found\n- **Risk Register**: Risks mentioned informally but no structured risk assessment\n- **Communication Plan**: Not addressed in either document\n- **Success Metrics**: Only high-level KPIs mentioned, needs detailed measurable criteria\n\n## Strengths\n\n- Clear project objectives with measurable outcomes\n- Well-defined scope boundaries and exclusions\n- Realistic timeline with major milestones identified",
      agenda_items_status: [
        { item_name: 'Project Objectives & Vision', status: 'covered', notes: 'Well documented in charter sections 2-3' },
        { item_name: 'Scope & Deliverables', status: 'covered', notes: 'Detailed in SOW with acceptance criteria' },
        { item_name: 'Stakeholder Identification', status: 'not_started', notes: 'No stakeholder map or RACI found' },
        { item_name: 'Timeline & Milestones', status: 'in_progress', notes: 'High-level timeline exists, needs detailed schedule' },
        { item_name: 'Risk Assessment', status: 'not_started', notes: 'No structured risk register found' },
        { item_name: 'Communication Plan', status: 'not_started', notes: 'Not addressed in documents' },
        { item_name: 'Success Metrics & KPIs', status: 'in_progress', notes: 'High-level KPIs mentioned, needs detail' },
        { item_name: 'Resource Allocation', status: 'in_progress', notes: 'Team roles listed but no capacity planning' },
        { item_name: 'Budget & Funding', status: 'covered', notes: 'Detailed budget breakdown in SOW' },
        { item_name: 'Action Items & Next Steps', status: 'not_started', notes: 'To be defined during kickoff' },
      ],
      readiness_score: 48,
      next_steps: [
        'Create a stakeholder map with RACI assignments',
        'Develop a formal risk register with mitigation strategies',
        'Draft a communication plan with cadence and channels',
        'Expand success metrics into measurable KPIs with targets',
        'Detail the project timeline with task-level dependencies',
      ],
      artifacts: [],
    },
  },
  {
    id: 'sample-3',
    role: 'user',
    text: "Let's work on the stakeholder identification section. Can you help me create a stakeholder map?",
    timestamp: '10:35 AM',
  },
  {
    id: 'sample-4',
    role: 'agent',
    text: '',
    timestamp: '10:36 AM',
    data: {
      response_type: 'artifact',
      title: 'Stakeholder Map: EV Charging Deployment',
      content:
        "Based on the project charter and SOW, I've identified the key stakeholders and created a comprehensive stakeholder map. Here are the stakeholder groups I've identified:\n\n**Executive Sponsors** - Decision makers with budget authority\n**Project Team** - Core delivery team members\n**External Partners** - Vendors and contractors\n**End Users** - Facility managers and EV drivers\n\nI've generated a RACI matrix artifact below that you can use directly in your kickoff presentation.",
      agenda_items_status: [
        { item_name: 'Project Objectives & Vision', status: 'covered', notes: 'Well documented in charter sections 2-3' },
        { item_name: 'Scope & Deliverables', status: 'covered', notes: 'Detailed in SOW with acceptance criteria' },
        { item_name: 'Stakeholder Identification', status: 'covered', notes: 'RACI matrix generated' },
        { item_name: 'Timeline & Milestones', status: 'in_progress', notes: 'High-level timeline exists, needs detailed schedule' },
        { item_name: 'Risk Assessment', status: 'not_started', notes: 'No structured risk register found' },
        { item_name: 'Communication Plan', status: 'not_started', notes: 'Not addressed in documents' },
        { item_name: 'Success Metrics & KPIs', status: 'in_progress', notes: 'High-level KPIs mentioned, needs detail' },
        { item_name: 'Resource Allocation', status: 'in_progress', notes: 'Team roles listed but no capacity planning' },
        { item_name: 'Budget & Funding', status: 'covered', notes: 'Detailed budget breakdown in SOW' },
        { item_name: 'Action Items & Next Steps', status: 'not_started', notes: 'To be defined during kickoff' },
      ],
      readiness_score: 58,
      next_steps: [
        'Review and validate stakeholder assignments',
        'Create a formal risk register',
        'Draft communication plan',
        'Detail success metrics with targets',
      ],
      artifacts: [
        {
          artifact_type: 'RACI Matrix',
          artifact_title: 'Stakeholder RACI Matrix - EV Charging Deployment',
          artifact_content:
            '| Activity | VP Operations (Sponsor) | PM (Sarah Chen) | Engineering Lead | Vendor (ChargePoint) | Facilities |\n|---|---|---|---|---|---|\n| Budget Approval | **A** | R | C | I | I |\n| Site Assessment | I | **A** | R | C | R |\n| Equipment Procurement | A | **R** | C | R | I |\n| Installation Oversight | I | **A** | R | R | C |\n| Testing & QA | I | A | **R** | R | C |\n| User Training | I | **A** | C | R | R |\n| Go-Live Decision | **A** | R | C | I | C |\n\n**Legend:** R = Responsible, A = Accountable, C = Consulted, I = Informed\n\n### Key Stakeholder Notes\n\n- **VP Operations**: Final decision authority on budget and go-live\n- **Sarah Chen (PM)**: Day-to-day project management and coordination\n- **Engineering Lead**: Technical oversight and quality assurance\n- **ChargePoint**: Equipment supply and installation support\n- **Facilities Team**: Site preparation and ongoing maintenance',
        },
      ],
    },
  },
]

// ---- Markdown Renderer ----

function formatInline(text: string): React.ReactNode {
  const parts: React.ReactNode[] = []
  let remaining = text
  let keyIdx = 0

  while (remaining.length > 0) {
    const codeMatch = remaining.match(/^`([^`]+)`/)
    if (codeMatch) {
      parts.push(
        <code key={keyIdx++} className="px-1.5 py-0.5 rounded bg-muted text-sm font-mono">
          {codeMatch[1]}
        </code>
      )
      remaining = remaining.slice(codeMatch[0].length)
      continue
    }

    const boldMatch = remaining.match(/^\*\*(.+?)\*\*/)
    if (boldMatch) {
      parts.push(
        <strong key={keyIdx++} className="font-semibold">
          {boldMatch[1]}
        </strong>
      )
      remaining = remaining.slice(boldMatch[0].length)
      continue
    }

    const italicMatch = remaining.match(/^\*(.+?)\*/)
    if (italicMatch) {
      parts.push(
        <em key={keyIdx++}>{italicMatch[1]}</em>
      )
      remaining = remaining.slice(italicMatch[0].length)
      continue
    }

    const linkMatch = remaining.match(/^\[([^\]]+)\]\(([^)]+)\)/)
    if (linkMatch) {
      parts.push(
        <a key={keyIdx++} href={linkMatch[2]} target="_blank" rel="noopener noreferrer" className="text-primary underline hover:opacity-80">
          {linkMatch[1]}
        </a>
      )
      remaining = remaining.slice(linkMatch[0].length)
      continue
    }

    const nextSpecial = remaining.search(/[`*\[]/)
    if (nextSpecial === -1) {
      parts.push(remaining)
      break
    } else if (nextSpecial === 0) {
      parts.push(remaining[0])
      remaining = remaining.slice(1)
    } else {
      parts.push(remaining.slice(0, nextSpecial))
      remaining = remaining.slice(nextSpecial)
    }
  }

  return parts.length === 1 && typeof parts[0] === 'string' ? parts[0] : <>{parts}</>
}

function renderMarkdown(text: string): React.ReactNode {
  if (!text) return null

  const lines = text.split('\n')
  const elements: React.ReactNode[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]

    if (line.startsWith('```')) {
      const codeLines: string[] = []
      i++
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i])
        i++
      }
      i++
      elements.push(
        <pre key={elements.length} className="p-3 rounded-lg bg-muted overflow-x-auto text-sm font-mono my-2">
          <code>{codeLines.join('\n')}</code>
        </pre>
      )
      continue
    }

    if (line.includes('|') && line.trim().startsWith('|')) {
      const tableLines: string[] = []
      while (i < lines.length && lines[i].includes('|') && lines[i].trim().startsWith('|')) {
        tableLines.push(lines[i])
        i++
      }
      const rows = tableLines
        .filter((r) => !r.match(/^\|[\s\-:|]+\|$/))
        .map((r) =>
          r
            .split('|')
            .filter((c) => c.trim() !== '')
            .map((c) => c.trim())
        )
      if (rows.length > 0) {
        const header = rows[0]
        const body = rows.slice(1)
        elements.push(
          <div key={elements.length} className="overflow-x-auto my-3">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr>
                  {header.map((h, hi) => (
                    <th key={hi} className="text-left p-2 border-b-2 border-border font-semibold text-foreground bg-muted/50">
                      {formatInline(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {body.map((row, ri) => (
                  <tr key={ri} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                    {row.map((cell, ci) => (
                      <td key={ci} className="p-2 text-muted-foreground">
                        {formatInline(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      }
      continue
    }

    if (line.startsWith('### ')) {
      elements.push(
        <h4 key={elements.length} className="font-semibold text-sm mt-4 mb-1.5 text-foreground">
          {formatInline(line.slice(4))}
        </h4>
      )
      i++
      continue
    }
    if (line.startsWith('## ')) {
      elements.push(
        <h3 key={elements.length} className="font-semibold text-base mt-4 mb-1.5 text-foreground font-serif">
          {formatInline(line.slice(3))}
        </h3>
      )
      i++
      continue
    }
    if (line.startsWith('# ')) {
      elements.push(
        <h2 key={elements.length} className="font-bold text-lg mt-5 mb-2 text-foreground font-serif">
          {formatInline(line.slice(2))}
        </h2>
      )
      i++
      continue
    }

    if (line.startsWith('- ') || line.startsWith('* ')) {
      elements.push(
        <li key={elements.length} className="ml-5 list-disc text-sm text-muted-foreground leading-relaxed">
          {formatInline(line.slice(2))}
        </li>
      )
      i++
      continue
    }

    if (/^\d+\.\s/.test(line)) {
      elements.push(
        <li key={elements.length} className="ml-5 list-decimal text-sm text-muted-foreground leading-relaxed">
          {formatInline(line.replace(/^\d+\.\s/, ''))}
        </li>
      )
      i++
      continue
    }

    if (!line.trim()) {
      elements.push(<div key={elements.length} className="h-2" />)
      i++
      continue
    }

    elements.push(
      <p key={elements.length} className="text-sm text-muted-foreground leading-relaxed">
        {formatInline(line)}
      </p>
    )
    i++
  }

  return <div className="space-y-1">{elements}</div>
}

// ---- Helper: Format file size ----

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

// ---- Status Helpers ----

function getStatusColor(status: string): string {
  switch (status) {
    case 'covered':
      return 'bg-green-100 text-green-800 border-green-300'
    case 'in_progress':
      return 'bg-amber-100 text-amber-800 border-amber-300'
    case 'not_started':
    default:
      return 'bg-gray-100 text-gray-600 border-gray-300'
  }
}

function getStatusIcon(status: string): React.ReactNode {
  switch (status) {
    case 'covered':
      return <FiCheck className="h-3.5 w-3.5 text-green-600" />
    case 'in_progress':
      return <FiClock className="h-3.5 w-3.5 text-amber-600" />
    case 'not_started':
    default:
      return <FiCircle className="h-3.5 w-3.5 text-gray-400" />
  }
}

function getStatusLabel(status: string): string {
  switch (status) {
    case 'covered':
      return 'Covered'
    case 'in_progress':
      return 'In Progress'
    case 'not_started':
    default:
      return 'Not Started'
  }
}

function getScoreColor(score: number): string {
  if (score >= 80) return 'text-green-700'
  if (score >= 50) return 'text-amber-700'
  return 'text-red-700'
}

function getScoreBarColor(score: number): string {
  if (score >= 80) return 'bg-green-500'
  if (score >= 50) return 'bg-amber-500'
  return 'bg-red-500'
}

// ---- Artifact Card ----

function ArtifactCard({ artifact }: { artifact: Artifact }) {
  const [expanded, setExpanded] = useState(true)
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(artifact.artifact_content ?? '')
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // fallback silent
    }
  }

  const handleDownload = () => {
    const content = artifact.artifact_content ?? ''
    const blob = new Blob([`# ${artifact.artifact_title ?? 'Artifact'}\n\n${content}`], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${(artifact.artifact_title ?? 'artifact').replace(/[^a-zA-Z0-9]/g, '_')}.md`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  return (
    <Card className="mt-3 border-primary/20 shadow-sm">
      <CardHeader className="pb-2 pt-3 px-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <Badge variant="outline" className="text-xs shrink-0 border-primary/30 text-primary">
              {artifact.artifact_type ?? 'Document'}
            </Badge>
            <span className="text-sm font-semibold text-foreground truncate font-serif">
              {artifact.artifact_title ?? 'Untitled Artifact'}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={handleCopy}>
                    {copied ? <FiCheck className="h-3.5 w-3.5 text-green-600" /> : <FiCopy className="h-3.5 w-3.5 text-muted-foreground" />}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{copied ? 'Copied!' : 'Copy to clipboard'}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={handleDownload}>
                    <FiDownload className="h-3.5 w-3.5 text-muted-foreground" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Download as .md</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => setExpanded(!expanded)}>
              {expanded ? <FiChevronUp className="h-3.5 w-3.5 text-muted-foreground" /> : <FiChevronDown className="h-3.5 w-3.5 text-muted-foreground" />}
            </Button>
          </div>
        </div>
      </CardHeader>
      {expanded && (
        <CardContent className="px-4 pb-3 pt-0">
          <Separator className="mb-3" />
          <div className="max-w-none">{renderMarkdown(artifact.artifact_content ?? '')}</div>
        </CardContent>
      )}
    </Card>
  )
}

// ---- Agent Message ----

function AgentMessage({ message }: { message: ChatMessage }) {
  const data = message.data
  const content = data?.content ?? message.text ?? ''
  const title = data?.title
  const responseType = data?.response_type
  const artifacts = Array.isArray(data?.artifacts) ? data.artifacts : []
  const nextSteps = Array.isArray(data?.next_steps) ? data.next_steps : []

  const typeIcon: Record<string, React.ReactNode> = {
    gap_analysis: <FiTarget className="h-4 w-4" />,
    guided_walkthrough: <FiBookOpen className="h-4 w-4" />,
    artifact: <FiList className="h-4 w-4" />,
    progress_update: <FiAward className="h-4 w-4" />,
    general: <FiMessageSquare className="h-4 w-4" />,
  }

  const typeLabel: Record<string, string> = {
    gap_analysis: 'Gap Analysis',
    guided_walkthrough: 'Guided Walkthrough',
    artifact: 'Artifact Generation',
    progress_update: 'Progress Update',
    general: 'Response',
  }

  return (
    <div className="flex justify-start">
      <div className="max-w-[85%] w-full">
        <Card className="bg-card shadow-md border-border/60">
          <CardContent className="p-4">
            {responseType && (
              <div className="flex items-center gap-2 mb-3">
                <Badge variant="secondary" className="text-xs flex items-center gap-1.5">
                  {typeIcon[responseType] ?? <FiMessageSquare className="h-3.5 w-3.5" />}
                  {typeLabel[responseType] ?? responseType}
                </Badge>
              </div>
            )}

            {title && (
              <h3 className="text-base font-semibold text-foreground mb-3 font-serif tracking-wide">
                {title}
              </h3>
            )}

            {content && (
              <div className="mb-2">{renderMarkdown(content)}</div>
            )}

            {nextSteps.length > 0 && (
              <div className="mt-4">
                <h4 className="text-sm font-semibold text-foreground mb-2 flex items-center gap-1.5">
                  <FiChevronRight className="h-3.5 w-3.5 text-primary" />
                  Next Steps
                </h4>
                <ul className="space-y-1.5">
                  {nextSteps.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-sm text-muted-foreground">
                      <span className="shrink-0 mt-0.5 h-5 w-5 rounded-full bg-primary/10 text-primary text-xs flex items-center justify-center font-medium">
                        {idx + 1}
                      </span>
                      <span className="leading-relaxed">{step}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {artifacts.length > 0 && (
              <div className="mt-3">
                {artifacts.map((art, idx) => (
                  <ArtifactCard key={idx} artifact={art} />
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        <span className="text-[11px] text-muted-foreground mt-1 block ml-1">{message.timestamp}</span>
      </div>
    </div>
  )
}

// ---- User Message ----

function UserMessage({ message }: { message: ChatMessage }) {
  const files = Array.isArray(message.files) ? message.files : []

  return (
    <div className="flex justify-end">
      <div className="max-w-[75%]">
        <div className="bg-primary text-primary-foreground rounded-2xl rounded-br-sm px-4 py-3 shadow-sm">
          <p className="text-sm leading-relaxed">{message.text}</p>
          {files.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {files.map((f, idx) => (
                <span key={idx} className="inline-flex items-center gap-1 text-xs bg-primary-foreground/20 rounded-full px-2 py-0.5">
                  <FiFile className="h-3 w-3" />
                  {f.name}
                </span>
              ))}
            </div>
          )}
        </div>
        <span className="text-[11px] text-muted-foreground mt-1 block text-right mr-1">{message.timestamp}</span>
      </div>
    </div>
  )
}

// ---- Typing Indicator ----

function TypingIndicator() {
  return (
    <div className="flex justify-start">
      <div className="bg-card border border-border/60 rounded-2xl rounded-bl-sm px-5 py-3 shadow-sm">
        <div className="flex items-center gap-1.5">
          <div className="h-2 w-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: '0ms' }} />
          <div className="h-2 w-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: '150ms' }} />
          <div className="h-2 w-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: '300ms' }} />
        </div>
      </div>
    </div>
  )
}

// ---- Welcome Card ----

function WelcomeCard({ onUploadClick }: { onUploadClick: () => void }) {
  return (
    <div className="flex items-center justify-center h-full px-6">
      <Card className="max-w-xl w-full shadow-md border-border/60">
        <CardContent className="p-8">
          <div className="text-center mb-6">
            <div className="mx-auto h-14 w-14 rounded-full bg-primary/10 flex items-center justify-center mb-4">
              <FiBookOpen className="h-7 w-7 text-primary" />
            </div>
            <h2 className="text-2xl font-bold text-foreground font-serif tracking-wide mb-2">
              Project Kickoff Companion
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-md mx-auto">
              Prepare for your project kickoff meeting with confidence. Upload your project documents and I will guide you through every agenda item.
            </p>
          </div>

          <Separator className="my-5" />

          <div className="grid grid-cols-2 gap-4 mb-6">
            <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/50">
              <FiTarget className="h-5 w-5 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-foreground">Gap Analysis</p>
                <p className="text-xs text-muted-foreground">Identify missing information against the agenda template</p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/50">
              <FiBookOpen className="h-5 w-5 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-foreground">Guided Walkthrough</p>
                <p className="text-xs text-muted-foreground">Step through each section with tailored prompts</p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/50">
              <FiList className="h-5 w-5 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-foreground">Artifact Generation</p>
                <p className="text-xs text-muted-foreground">Create stakeholder maps, action items, and more</p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/50">
              <FiAward className="h-5 w-5 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-foreground">Progress Tracking</p>
                <p className="text-xs text-muted-foreground">Monitor readiness across all agenda items</p>
              </div>
            </div>
          </div>

          <Button className="w-full gap-2" onClick={onUploadClick}>
            <FiUploadCloud className="h-4 w-4" />
            Upload Project Documents to Begin
          </Button>
          <p className="text-xs text-center text-muted-foreground mt-3">
            Supports PDF, DOCX, and TXT files. Or simply start by typing a message below.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

// ---- Progress Sidebar ----

function ProgressSidebar({
  agendaItems,
  readinessScore,
  onItemClick,
}: {
  agendaItems: AgendaItemStatus[]
  readinessScore: number
  onItemClick: (itemName: string) => void
}) {
  const safeItems = Array.isArray(agendaItems) ? agendaItems : []
  const safeScore = typeof readinessScore === 'number' ? readinessScore : 0

  const covered = safeItems.filter((i) => i.status === 'covered').length
  const inProgress = safeItems.filter((i) => i.status === 'in_progress').length
  const notStarted = safeItems.filter((i) => i.status === 'not_started').length

  return (
    <div className="flex flex-col h-full">
      <div className="p-5 border-b border-border/60">
        <h3 className="text-sm font-semibold text-foreground mb-3 font-serif tracking-wide">
          Kickoff Readiness
        </h3>
        <div className="flex items-end gap-3 mb-2">
          <span className={cn('text-4xl font-bold font-serif tracking-tight', getScoreColor(safeScore))}>
            {safeScore}
          </span>
          <span className="text-sm text-muted-foreground mb-1">/ 100</span>
        </div>
        <div className="h-2.5 w-full bg-muted rounded-full overflow-hidden">
          <div className={cn('h-full rounded-full transition-all duration-700', getScoreBarColor(safeScore))} style={{ width: `${safeScore}%` }} />
        </div>
        <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-green-500 inline-block" />
            {covered} covered
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-500 inline-block" />
            {inProgress} in progress
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-gray-400 inline-block" />
            {notStarted} remaining
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {safeItems.length > 0 ? (
          <div className="p-4">
            <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-3">
              Agenda Checklist
            </h4>
            <div className="space-y-1.5">
              {safeItems.map((item, idx) => (
                <button
                  key={idx}
                  className="w-full text-left p-2.5 rounded-lg hover:bg-muted/60 transition-colors group flex items-start gap-2.5"
                  onClick={() => onItemClick(item.item_name)}
                >
                  <span className="shrink-0 mt-0.5">{getStatusIcon(item.status)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-foreground truncate block">
                        {item.item_name}
                      </span>
                      <Badge variant="outline" className={cn('text-[10px] shrink-0 px-1.5 py-0', getStatusColor(item.status))}>
                        {getStatusLabel(item.status)}
                      </Badge>
                    </div>
                    {item.notes && (
                      <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2 leading-relaxed">
                        {item.notes}
                      </p>
                    )}
                  </div>
                  <FiChevronRight className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0 mt-1" />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="text-center py-12">
              <FiTarget className="h-8 w-8 text-muted-foreground/30 mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">
                Upload documents to see agenda progress
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ---- Main Page ----

export default function Page() {
  const [sessionId, setSessionId] = useState<string>('')

  useEffect(() => {
    setSessionId(crypto.randomUUID())
  }, [])

  const agentActivity = useLyzrAgentEvents(sessionId || null)

  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [inputText, setInputText] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [pendingFiles, setPendingFiles] = useState<File[]>([])
  const [uploadedAssetIds, setUploadedAssetIds] = useState<string[]>([])
  const [uploadedFileInfos, setUploadedFileInfos] = useState<UploadedFileInfo[]>([])
  const [isUploading, setIsUploading] = useState(false)
  const [initialUploadDone, setInitialUploadDone] = useState(false)

  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [agendaItems, setAgendaItems] = useState<AgendaItemStatus[]>([])
  const [readinessScore, setReadinessScore] = useState(0)

  const [showSampleData, setShowSampleData] = useState(false)

  const [isDragging, setIsDragging] = useState(false)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isLoading])

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 150) + 'px'
    }
  }, [inputText])

  const displayMessages = showSampleData && messages.length === 0 ? SAMPLE_MESSAGES : messages
  const displayAgendaItems = showSampleData && messages.length === 0
    ? (SAMPLE_MESSAGES[SAMPLE_MESSAGES.length - 1]?.data?.agenda_items_status ?? [])
    : agendaItems
  const displayScore = showSampleData && messages.length === 0
    ? (SAMPLE_MESSAGES[SAMPLE_MESSAGES.length - 1]?.data?.readiness_score ?? 0)
    : readinessScore

  const getTimestamp = useCallback(() => {
    const now = new Date()
    return now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
  }, [])

  const handleFileSelect = useCallback((files: FileList | null) => {
    if (!files) return
    const fileArray = Array.from(files)
    setPendingFiles((prev) => [...prev, ...fileArray])
  }, [])

  const removePendingFile = useCallback((index: number) => {
    setPendingFiles((prev) => prev.filter((_, i) => i !== index))
  }, [])

  const handleUploadFiles = useCallback(async (filesToUpload: File[]): Promise<string[]> => {
    if (filesToUpload.length === 0) return []

    setIsUploading(true)
    const infos: UploadedFileInfo[] = filesToUpload.map((f) => ({
      name: f.name,
      size: f.size,
      status: 'uploading' as const,
    }))
    setUploadedFileInfos((prev) => [...prev, ...infos])

    try {
      const uploadResult = await uploadFiles(filesToUpload)

      if (uploadResult.success) {
        const newAssetIds = Array.isArray(uploadResult.asset_ids) ? uploadResult.asset_ids : []
        setUploadedAssetIds((prev) => [...prev, ...newAssetIds])
        setUploadedFileInfos((prev) =>
          prev.map((f) => {
            const match = infos.find((i) => i.name === f.name)
            if (match) return { ...f, status: 'uploaded' as const }
            return f
          })
        )
        setIsUploading(false)
        return newAssetIds
      } else {
        setUploadedFileInfos((prev) =>
          prev.map((f) => {
            const match = infos.find((i) => i.name === f.name)
            if (match) return { ...f, status: 'error' as const }
            return f
          })
        )
        setError('File upload failed. Please try again.')
        setIsUploading(false)
        return []
      }
    } catch {
      setIsUploading(false)
      setError('File upload failed. Please try again.')
      return []
    }
  }, [])

  const updateSidebarFromResponse = useCallback((data: AgentResponseData) => {
    const items = Array.isArray(data?.agenda_items_status) ? data.agenda_items_status : []
    if (items.length > 0) {
      setAgendaItems(items)
    }
    if (typeof data?.readiness_score === 'number') {
      setReadinessScore(data.readiness_score)
    }
  }, [])

  const handleSend = useCallback(async () => {
    const trimmed = inputText.trim()
    if (!trimmed && pendingFiles.length === 0) return
    if (isLoading) return

    setError(null)

    let currentAssetIds: string[] = [...uploadedAssetIds]
    const filesForMessage: UploadedFileInfo[] = []
    let newlyUploadedIds: string[] = []

    if (pendingFiles.length > 0) {
      newlyUploadedIds = await handleUploadFiles(pendingFiles)
      currentAssetIds = [...currentAssetIds, ...newlyUploadedIds]
      pendingFiles.forEach((f) => {
        filesForMessage.push({ name: f.name, size: f.size, status: 'uploaded' })
      })
      setPendingFiles([])
    }

    const messageText = trimmed || 'Please analyze the uploaded documents against the kickoff agenda template.'

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      text: messageText,
      timestamp: getTimestamp(),
      files: filesForMessage.length > 0 ? filesForMessage : undefined,
    }
    setMessages((prev) => [...prev, userMsg])
    setInputText('')

    setIsLoading(true)
    agentActivity.setProcessing(true)

    try {
      const options: { session_id?: string; assets?: string[] } = {
        session_id: sessionId,
      }

      if (newlyUploadedIds.length > 0) {
        options.assets = newlyUploadedIds
      } else if (!initialUploadDone && currentAssetIds.length > 0) {
        options.assets = currentAssetIds
        setInitialUploadDone(true)
      }

      const result = await callAIAgent(messageText, AGENT_ID, options)

      if (result.success) {
        const data = result?.response?.result as AgentResponseData | undefined
        const agentMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'agent',
          text: data?.content ?? result?.response?.message ?? '',
          data: data ?? undefined,
          timestamp: getTimestamp(),
        }
        setMessages((prev) => [...prev, agentMsg])

        if (data) {
          updateSidebarFromResponse(data)
        }
      } else {
        setError(result?.error ?? 'Failed to get response from the agent.')
      }
    } catch {
      setError('An unexpected error occurred. Please try again.')
    } finally {
      setIsLoading(false)
      agentActivity.setProcessing(false)
    }
  }, [inputText, pendingFiles, isLoading, uploadedAssetIds, sessionId, initialUploadDone, getTimestamp, handleUploadFiles, updateSidebarFromResponse, agentActivity])

  const handleAgendaItemClick = useCallback((itemName: string) => {
    setInputText(`Let's discuss the "${itemName}" section. What do we need to prepare?`)
    textareaRef.current?.focus()
  }, [])

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        handleSend()
      }
    },
    [handleSend]
  )

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setIsDragging(false)
      handleFileSelect(e.dataTransfer.files)
    },
    [handleFileSelect]
  )

  const hasMessages = displayMessages.length > 0

  return (
    <TooltipProvider>
      <div className="h-screen flex flex-col bg-background">
        {/* Header */}
        <header className="shrink-0 border-b border-border/60 bg-card/80 backdrop-blur-sm px-4 py-3">
          <div className="flex items-center justify-between max-w-screen-2xl mx-auto">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center">
                <FiBookOpen className="h-5 w-5 text-primary" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-foreground font-serif tracking-wide leading-tight">
                  Project Kickoff Companion
                </h1>
                <p className="text-xs text-muted-foreground">
                  Prepare, analyze, and track your kickoff readiness
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              {uploadedFileInfos.length > 0 && (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <FiFile className="h-3.5 w-3.5" />
                  <span>{uploadedFileInfos.filter((f) => f.status === 'uploaded').length} docs uploaded</span>
                </div>
              )}

              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">Sample Data</span>
                <Switch
                  checked={showSampleData}
                  onCheckedChange={setShowSampleData}
                />
              </div>

              <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => setSidebarOpen(!sidebarOpen)}>
                {sidebarOpen ? <FiX className="h-4 w-4" /> : <FiMenu className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </header>

        {/* Main content */}
        <div className="flex-1 flex min-h-0">
          {/* Chat Panel */}
          <div className="flex-1 flex flex-col min-w-0 relative">
            {/* Messages area */}
            <div
              className={cn('flex-1 overflow-y-auto relative', isDragging && 'ring-2 ring-primary ring-inset bg-primary/5')}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              {isDragging && (
                <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/80 backdrop-blur-sm">
                  <div className="flex flex-col items-center gap-3 pointer-events-none">
                    <FiUploadCloud className="h-12 w-12 text-primary" />
                    <p className="text-lg font-medium text-foreground font-serif">Drop files here</p>
                    <p className="text-sm text-muted-foreground">PDF, DOCX, or TXT</p>
                  </div>
                </div>
              )}

              {!hasMessages ? (
                <WelcomeCard onUploadClick={() => fileInputRef.current?.click()} />
              ) : (
                <div className="max-w-3xl mx-auto px-4 py-6 space-y-5">
                  {displayMessages.map((msg) =>
                    msg.role === 'user' ? (
                      <UserMessage key={msg.id} message={msg} />
                    ) : (
                      <AgentMessage key={msg.id} message={msg} />
                    )
                  )}
                  {isLoading && <TypingIndicator />}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </div>

            {/* Error message */}
            {error && (
              <div className="px-4 pb-2">
                <div className="max-w-3xl mx-auto">
                  <div className="flex items-center gap-2 text-sm text-destructive bg-destructive/10 rounded-lg px-3 py-2">
                    <FiAlertCircle className="h-4 w-4 shrink-0" />
                    <span>{error}</span>
                    <Button variant="ghost" size="sm" className="ml-auto h-6 w-6 p-0" onClick={() => setError(null)}>
                      <FiX className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* File chips */}
            {pendingFiles.length > 0 && (
              <div className="px-4 pb-2">
                <div className="max-w-3xl mx-auto">
                  <div className="flex flex-wrap gap-2">
                    {pendingFiles.map((file, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 text-xs bg-muted rounded-full px-3 py-1.5 text-foreground"
                      >
                        <FiFile className="h-3 w-3 text-muted-foreground" />
                        <span className="max-w-[150px] truncate">{file.name}</span>
                        <span className="text-muted-foreground">({formatFileSize(file.size)})</span>
                        <button onClick={() => removePendingFile(idx)} className="ml-0.5 hover:text-destructive transition-colors">
                          <FiX className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Input bar */}
            <div className="shrink-0 border-t border-border/60 bg-card/80 backdrop-blur-sm p-4">
              <div className="max-w-3xl mx-auto">
                <div className="flex items-end gap-2">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-10 w-10 p-0 shrink-0 rounded-full"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isUploading}
                      >
                        {isUploading ? (
                          <FiLoader className="h-4 w-4 animate-spin text-muted-foreground" />
                        ) : (
                          <FiPaperclip className="h-4 w-4 text-muted-foreground" />
                        )}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Attach files (PDF, DOCX, TXT)</TooltipContent>
                  </Tooltip>

                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    accept=".pdf,.docx,.txt"
                    multiple
                    onChange={(e) => {
                      handleFileSelect(e.target.files)
                      if (e.target) e.target.value = ''
                    }}
                  />

                  <div className="flex-1 relative">
                    <textarea
                      ref={textareaRef}
                      className="w-full resize-none rounded-xl border border-input bg-background px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent transition-all"
                      placeholder="Ask about your kickoff preparation..."
                      rows={1}
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      onKeyDown={handleKeyDown}
                      disabled={isLoading}
                    />
                  </div>

                  <Button
                    size="sm"
                    className="h-10 w-10 p-0 shrink-0 rounded-full"
                    onClick={handleSend}
                    disabled={isLoading || (!inputText.trim() && pendingFiles.length === 0)}
                  >
                    {isLoading ? (
                      <FiLoader className="h-4 w-4 animate-spin" />
                    ) : (
                      <FiSend className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </div>

          {/* Sidebar */}
          {sidebarOpen && (
            <aside className="w-80 shrink-0 border-l border-border/60 bg-card/50 hidden md:flex flex-col">
              <ProgressSidebar
                agendaItems={displayAgendaItems}
                readinessScore={displayScore}
                onItemClick={handleAgendaItemClick}
              />

              {/* Agent Info */}
              <div className="shrink-0 border-t border-border/60 p-4">
                <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">
                  Powered By
                </h4>
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
                    <FiMessageSquare className="h-4 w-4 text-primary" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">Kickoff Companion Agent</p>
                    <div className="flex items-center gap-1.5">
                      <span className={cn('h-1.5 w-1.5 rounded-full', isLoading ? 'bg-amber-500 animate-pulse' : 'bg-green-500')} />
                      <span className="text-xs text-muted-foreground">{isLoading ? 'Processing...' : 'Ready'}</span>
                    </div>
                  </div>
                </div>
              </div>
            </aside>
          )}
        </div>

        {/* Agent Activity Panel */}
        <AgentActivityPanel
          isConnected={agentActivity.isConnected}
          events={agentActivity.events}
          thinkingEvents={agentActivity.thinkingEvents}
          lastThinkingMessage={agentActivity.lastThinkingMessage}
          activeAgentId={agentActivity.activeAgentId}
          activeAgentName={agentActivity.activeAgentName}
          isProcessing={agentActivity.isProcessing}
        />
      </div>
    </TooltipProvider>
  )
}
