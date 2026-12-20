import React, { useState } from 'react';
import { 
  Plus, 
  Trash2, 
  MoveUp, 
  MoveDown, 
  ChevronRight, 
  ChevronDown, 
  Clock, 
  Save, 
  Play, 
  ArrowLeft, 
  CornerDownRight, 
  RotateCcw,
  Calculator,
  Sliders,
  Volume2,
  Bell,
  Sparkles,
  GripVertical,
  ListPlus
} from 'lucide-react';
import { EventModel, ProgrammeItem, ProgrammeItemType, BellTone, PerEventSoundMode, PerEventVoiceMode, RunMode } from '../../types';
import { StorageService } from '../../services/storage';
import { AudioEngine } from '../../services/audioEngine';
import { formatDurationHuman } from '../../utils/timeFormatters';
import { calculateTotalPlannedSeconds, countTotalSegments, flattenProgrammeTree, moveItemInArray, applyHierarchyDrop, DragHierarchyIntent, HierarchyOverflowDetails } from '../../utils/treeFlattener';
import { findProgrammeItem, findProgrammeParent, remainingChildBudget, validateProgrammeBudget } from '../../services/programmeBudget';
import { normalizeClock, resolveClockWindow, summarizeBudget } from '../../services/clockSchedule';
import { ConfirmModal } from '../common/ConfirmModal';
import { TimeAllocationCalculatorModal } from '../calculator/TimeAllocationCalculatorModal';
import { RingingTonePicker } from '../common/RingingTonePicker';
import { RingingToneService } from '../../services/ringingToneService';
import { ProgrammeExportModal } from '../programme/ProgrammeExportModal';
import { ClockTimeInput } from '../common/ClockTimeInput';
import { SmartProgrammeImportModal } from './SmartProgrammeImportModal';

interface ProgrammeBuilderProps {
  initialEvent?: EventModel | null;
  onSave: (event: EventModel) => void;
  onCancel: () => void;
  onStartRun: (event: EventModel) => void;
}

export const ProgrammeBuilder: React.FC<ProgrammeBuilderProps> = ({
  initialEvent,
  onSave,
  onCancel,
  onStartRun
}) => {
  const [name, setName] = useState<string>(initialEvent?.name || 'New Event Programme');
  const [date, setDate] = useState<string>(initialEvent?.date || new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState<string>(initialEvent?.notes || '');
  const [runMode, setRunMode] = useState<RunMode>(initialEvent?.runMode || 'continuous');
  const [soundMode, setSoundMode] = useState<PerEventSoundMode>(initialEvent?.soundMode || 'bell_only');
  const [bellTone, setBellTone] = useState<BellTone>(RingingToneService.normalizeId(initialEvent?.bellTone || StorageService.getSettings().bellTone));
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [voiceMode, setVoiceMode] = useState<PerEventVoiceMode>(initialEvent?.voiceMode || 'tts');
  const [items, setItems] = useState<ProgrammeItem[]>(initialEvent?.items || [
    {
      id: `item-${Date.now()}-1`,
      type: 'segment',
      name: 'Welcome & Opening Remarks',
      plannedDuration: 300, // 5m
      isFlexible: false,
      warningThreshold: 0,
      soundMode: 'bell_only',
      bellTone: 'mechanical_ringer',
      voiceMode: 'tts'
    },
    {
      id: `item-${Date.now()}-2`,
      type: 'segment',
      name: 'Praise & Worship',
      plannedDuration: 1200, // 20m
      isFlexible: false,
      warningThreshold: 0,
      soundMode: 'bell_only',
      bellTone: 'service_bell',
      voiceMode: 'tts'
    },
    {
      id: `item-${Date.now()}-3`,
      type: 'segment',
      name: 'Keynote Message / Sermon',
      plannedDuration: 2700, // 45m
      isFlexible: false,
      warningThreshold: 0,
      soundMode: 'bell_and_alert',
      bellTone: 'heavy_bell',
      voiceMode: 'tts'
    },
    {
      id: `item-${Date.now()}-4`,
      type: 'segment',
      name: 'Announcements & Closing',
      plannedDuration: 300, // 5m
      isFlexible: true,
      warningThreshold: 0,
      soundMode: 'off',
      voiceMode: 'off'
    }
  ]);

  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>({});
  const [editingDrawerId, setEditingDrawerId] = useState<string | null>(null);

  // Modals & confirmation dialogs (Requirements 16 & 17)
  const [isDiscardModalOpen, setIsDiscardModalOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<{ id: string; name: string } | null>(null);
  const [isCalculatorOpen, setIsCalculatorOpen] = useState(false);
  const [isSmartImportOpen, setIsSmartImportOpen] = useState(false);
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [dragOverItemId, setDragOverItemId] = useState<string | null>(null);
  const [dragStartX, setDragStartX] = useState<number>(0);
  const [dragIntent, setDragIntent] = useState<DragHierarchyIntent>('reorder');
  const [hierarchyOverflowModal, setHierarchyOverflowModal] = useState<HierarchyOverflowDetails | null>(null);

  const [startTime, setStartTime] = useState<string>(initialEvent?.startTime || '');
  const [targetEndTime, setTargetEndTime] = useState<string>(initialEvent?.targetEndTime || '');
  const [targetEndNextDay, setTargetEndNextDay] = useState(Boolean(initialEvent?.targetEndNextDay));
  const [clockFormat, setClockFormat] = useState<'12h' | '24h'>('12h');
  const [intelligenceNotice, setIntelligenceNotice] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setIntelligenceNotice(msg);
    setTimeout(() => setIntelligenceNotice(null), 4500);
  };

  const findParentOfItem = findProgrammeParent;

  const toggleExpand = (id: string) => {
    setExpandedItems(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleAddItem = (type: ProgrammeItemType, parentId?: string) => {
    if (parentId) {
      const parent = findProgrammeItem(items, parentId);
      if (parent) {
        const remaining = remainingChildBudget(parent);
        if (remaining <= 0) {
          showNotice(`Cannot add a sub-segment to “${parent.name}”: its ${formatDurationHuman(parent.plannedDuration)} allowance is fully allocated.`);
          return;
        }

        const newItem: ProgrammeItem = {
          id: `item-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
          type,
          name: type === 'transition' ? 'Sub-Transition' : 'Sub-Activity',
          plannedDuration: Math.min(300, remaining),
          isFlexible: type === 'transition',
          warningThreshold: 0,
          soundMode: 'bell_only',
          bellTone: 'mechanical_ringer',
          voiceMode: 'tts'
        };

        const addItemToParent = (list: ProgrammeItem[]): ProgrammeItem[] => {
          return list.map(item => {
            if (item.id === parentId) {
              return {
                ...item,
                children: [...(item.children || []), newItem]
              };
            }
            if (item.children) {
              return { ...item, children: addItemToParent(item.children) };
            }
            return item;
          });
        };
        setItems(addItemToParent(items));
        setExpandedItems(prev => ({ ...prev, [parentId]: true }));
        return;
      }
    }

    const newItem: ProgrammeItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      type,
      name: type === 'transition' ? 'Transition / Movement' : 'New Activity',
      plannedDuration: type === 'transition' ? 180 : 300,
      isFlexible: type === 'transition',
      warningThreshold: 0,
      soundMode: 'bell_only',
      bellTone: 'mechanical_ringer',
      voiceMode: 'tts'
    };
    setItems([...items, newItem]);
  };

  const handleUpdateItem = (id: string, updates: Partial<ProgrammeItem>) => {
    const sanitizedUpdates = { ...updates };

    if (sanitizedUpdates.plannedDuration !== undefined) {
      // Intelligence Check 1: Sub-segment must not exceed main segment available duration
      const parent = findParentOfItem(items, id);
      if (parent) {
        const siblingsTotal = (parent.children || []).filter(c => c.id !== id).reduce((sum, c) => sum + c.plannedDuration, 0);
        const maxAllowed = Math.max(0, parent.plannedDuration - siblingsTotal);
        if (sanitizedUpdates.plannedDuration > maxAllowed) {
          showNotice(`Cannot set “${findProgrammeItem(items, id)?.name || 'sub-segment'}” to ${formatDurationHuman(sanitizedUpdates.plannedDuration)}. Only ${formatDurationHuman(maxAllowed)} is available in “${parent.name}”.`);
          return;
        }
      }
      const currentItem = findProgrammeItem(items, id);
      const currentSubTotal = (currentItem?.children || []).reduce((sum, child) => sum + child.plannedDuration, 0);
      if (sanitizedUpdates.plannedDuration < currentSubTotal) {
        showNotice(`Cannot reduce “${currentItem?.name}” below its allocated sub-segments (${formatDurationHuman(currentSubTotal)}).`);
        return;
      }
    }

    const updateRecursive = (list: ProgrammeItem[]): ProgrammeItem[] => {
      return list.map(item => {
        if (item.id === id) {
          return { ...item, ...sanitizedUpdates };
        }
        if (item.children) {
          return { ...item, children: updateRecursive(item.children) };
        }
        return item;
      });
    };
    setItems(updateRecursive(items));
  };

  // Delete activity confirmation (Requirement 17)
  const confirmDeleteItem = () => {
    if (!itemToDelete) return;
    const targetId = itemToDelete.id;
    const deleteRecursive = (list: ProgrammeItem[]): ProgrammeItem[] => {
      return list
        .filter(item => item.id !== targetId)
        .map(item => {
          if (item.children) {
            return { ...item, children: deleteRecursive(item.children) };
          }
          return item;
        });
    };
    setItems(deleteRecursive(items));
    setItemToDelete(null);
  };

  const handleAddNextAfter = (afterId: string, type: ProgrammeItemType = 'segment') => {
    const parent = findParentOfItem(items, afterId);
    if (parent) {
      const remaining = remainingChildBudget(parent);
      if (remaining <= 0) {
        showNotice(`Cannot insert another sub-activity under “${parent.name}”: its ${formatDurationHuman(parent.plannedDuration)} allowance is full.`);
        return;
      }
      const newChild: ProgrammeItem = {
        id: `item-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        type,
        name: 'New Sub-Activity',
        plannedDuration: Math.min(300, remaining),
        isFlexible: type === 'transition',
        warningThreshold: 0,
        soundMode: 'bell_only',
        bellTone: 'mechanical_ringer',
        voiceMode: 'tts'
      };
      const insertChild = (list: ProgrammeItem[]): ProgrammeItem[] => list.map(it => {
        if (it.id === parent.id && it.children) {
          const idx = it.children.findIndex(c => c.id === afterId);
          const next = [...it.children];
          next.splice(idx >= 0 ? idx + 1 : next.length, 0, newChild);
          return { ...it, children: next };
        }
        return it.children ? { ...it, children: insertChild(it.children) } : it;
      });
      setItems(insertChild(items));
      return;
    }

    const newItem: ProgrammeItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      type,
      name: 'New Activity',
      plannedDuration: 300,
      isFlexible: true,
      warningThreshold: 0,
      soundMode: 'bell_only',
      bellTone: 'mechanical_ringer',
      voiceMode: 'tts'
    };
    const rootIdx = items.findIndex(i => i.id === afterId);
    if (rootIdx >= 0) {
      const next = [...items];
      next.splice(rootIdx + 1, 0, newItem);
      setItems(next);
    } else {
      setItems([...items, newItem]);
    }
  };

  const executeHierarchyTransition = (
    dragId: string,
    dropId: string,
    intent: DragHierarchyIntent,
    resolution?: 'cap' | 'expand'
  ) => {
    const res = applyHierarchyDrop(items, dragId, dropId, intent, resolution);
    if (res.status === 'overflow') {
      setHierarchyOverflowModal(res.overflow);
      return;
    }
    if (res.status === 'applied') {
      setItems(res.items);
      if (res.nestedUnderId) {
        setExpandedItems(prev => ({ ...prev, [res.nestedUnderId!]: true }));
        showNotice('Hierarchy updated cleanly.');
      } else if (intent === 'outdent') {
        showNotice('Promoted item out one hierarchy level.');
      }
      setHierarchyOverflowModal(null);
    }
  };

  const handleMove = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= items.length) return;
    setItems(moveItemInArray(items, index, targetIdx));
  };

  // Discard logic (Requirement 16)
  const handleDiscardClick = () => {
    setIsDiscardModalOpen(true);
  };

  const handleConfirmDiscard = () => {
    setIsDiscardModalOpen(false);
    onCancel();
  };

  const handleSave = (): EventModel | null => {
    try {
      resolveClockWindow({ date, startTime, targetEndTime, targetEndNextDay });
      validateProgrammeBudget(items);
    } catch (error) {
      showNotice((error as Error).message);
      return null;
    }
    const eventToSave: EventModel = {
      id: initialEvent?.id || `event-${Date.now()}`,
      name: name.trim() || 'Untitled Event',
      date,
      startTime: startTime.trim() ? normalizeClock(startTime) : undefined,
      targetEndTime: targetEndTime.trim() ? normalizeClock(targetEndTime) : undefined,
      latestEndTime: undefined,
      targetEndNextDay,
      latestEndNextDay: false,
      notes,
      runMode,
      soundMode,
      bellTone,
      voiceMode,
      items,
      isTemplate: initialEvent?.isTemplate || false,
      createdAt: initialEvent?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    StorageService.saveEvent(eventToSave);
    onSave(eventToSave);
    return eventToSave;
  };

  const handleSaveAndRun = () => {
    const saved = handleSave();
    if (saved) onStartRun(saved);
  };

  const totalPlannedSec = calculateTotalPlannedSeconds(items);
  const totalSegmentsCount = countTotalSegments(items);
  let budgetError = '';
  let windowSeconds: number | null = null;
  try { windowSeconds = resolveClockWindow({ date, startTime, targetEndTime, targetEndNextDay }).budgetSeconds; }
  catch (error) { budgetError = (error as Error).message; }
  const budget = summarizeBudget(items, windowSeconds);

  // Render individual item row
  const renderItemRow = (item: ProgrammeItem, index: number, depth: number = 0) => {
    const hasChildren = Boolean(item.children && item.children.length > 0);
    const isExpanded = expandedItems[item.id] ?? true;
    const isDrawerOpen = editingDrawerId === item.id;
    const durationMinutes = Math.floor(item.plannedDuration / 60);
    const durationSeconds = item.plannedDuration % 60;

    // Sub-segment ceiling calculation
    const parent = depth > 0 ? findParentOfItem(items, item.id) : undefined;
    const siblingTotal = parent ? (parent.children || []).filter(c => c.id !== item.id).reduce((s, c) => s + c.plannedDuration, 0) : 0;
    const maxAllowedForThisChild = parent ? Math.max(0, parent.plannedDuration - siblingTotal) : 999999;
    const subTotal = hasChildren ? (item.children || []).reduce((s, c) => s + c.plannedDuration, 0) : 0;

    return (
      <div key={item.id} className="space-y-2">
        <div
          draggable
          onDragStart={(e) => {
            e.stopPropagation();
            setDraggedItemId(item.id);
            setDragStartX(e.clientX);
            setDragIntent('reorder');
          }}
          onDragOver={(e) => {
            if (!draggedItemId) return;
            e.preventDefault();
            e.stopPropagation();
            const dx = e.clientX - dragStartX;
            const nextIntent: DragHierarchyIntent =
              dx >= 36 ? 'indent' : dx <= -36 ? 'outdent' : 'reorder';
            setDragOverItemId(item.id);
            setDragIntent(nextIntent);
          }}
          onDragLeave={() => {
            if (dragOverItemId === item.id) setDragOverItemId(null);
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (draggedItemId) {
              const dx = e.clientX - dragStartX;
              const dropIntent: DragHierarchyIntent =
                dx >= 36 ? 'indent' : dx <= -36 ? 'outdent' : 'reorder';
              executeHierarchyTransition(draggedItemId, item.id, dropIntent);
            }
            setDraggedItemId(null);
            setDragOverItemId(null);
            setDragIntent('reorder');
          }}
          onDragEnd={() => {
            setDraggedItemId(null);
            setDragOverItemId(null);
            setDragIntent('reorder');
          }}
          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl border transition-all ${
            dragOverItemId === item.id && dragIntent === 'indent'
              ? 'border-indigo-400 bg-indigo-950/35 ring-2 ring-indigo-500/50 translate-x-5'
              : dragOverItemId === item.id && dragIntent === 'outdent'
              ? 'border-emerald-400 bg-emerald-950/30 ring-2 ring-emerald-500/40 -translate-x-3'
              : dragOverItemId === item.id
              ? 'border-blue-400 bg-blue-950/30 ring-2 ring-blue-500/40'
              : item.type === 'transition'
              ? 'bg-[#152238]/60 border-blue-500/30 hover:border-blue-400'
              : 'bg-[#0B1328] border-[#1C2B48] hover:border-slate-600'
          }`}
          style={{ marginLeft: `${depth * 28}px` }}
        >
          {/* Left: Drag Handle, Type, Name, Flexible Tag */}
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <span
              className="cursor-grab active:cursor-grabbing p-1 rounded text-slate-500 hover:text-slate-200 flex-shrink-0"
              title="Drag to reorder"
            >
              <GripVertical className="w-4 h-4" />
            </span>

            {depth > 0 && (
              <CornerDownRight className="w-4 h-4 text-slate-500 flex-shrink-0" />
            )}

            {hasChildren && (
              <button
                onClick={() => toggleExpand(item.id)}
                className="p-1 rounded text-slate-400 hover:text-white"
              >
                {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              </button>
            )}

            <div className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-bold tracking-wider ${
              item.type === 'transition'
                ? 'bg-blue-600/20 text-blue-300 border border-blue-500/30'
                : depth > 0
                ? 'bg-indigo-950/70 text-indigo-300 border border-indigo-500/30'
                : 'bg-slate-800 text-slate-300 border border-slate-700'
            }`}>
              {item.type === 'transition' ? 'TRANSITION' : depth > 0 ? 'SUB-ACTIVITY' : 'ACTIVITY'}
            </div>

            <div className="flex min-w-[150px] flex-1 flex-col gap-1">
            <input
              type="text"
              value={item.name}
              maxLength={160}
              onChange={(e) => handleUpdateItem(item.id, { name: e.target.value })}
              className="bg-transparent font-semibold text-sm text-white focus:bg-[#060A14] focus:ring-1 focus:ring-blue-500 rounded px-2 py-1 flex-1 min-w-[140px] border border-transparent hover:border-[#1E2E4A]"
              placeholder={depth > 0 ? 'Sub-Activity Title...' : 'Activity Title...'}
            />
            <input aria-label={`Person in charge for ${item.name}`} type="text" maxLength={120}
              value={item.personInCharge ?? item.speaker?.name ?? ''}
              onChange={event => handleUpdateItem(item.id, { personInCharge: event.target.value })}
              placeholder="Person in charge (optional)" className="rounded-lg border border-transparent bg-transparent px-2 py-1 text-xs text-slate-400 focus:border-blue-500 focus:outline-none" />
            <input aria-label={`Phone number for ${item.name}`} type="tel" maxLength={32}
              value={item.personPhone ?? ''}
              onChange={event => handleUpdateItem(item.id, { personPhone: event.target.value })}
              placeholder="Phone number (optional, with country code)" className="rounded-lg border border-transparent bg-transparent px-2 py-1 text-xs text-slate-400 focus:border-blue-500 focus:outline-none" />
            </div>

            {/* Flexible / Fixed switch */}
            <button
              onClick={() => handleUpdateItem(item.id, { isFlexible: !item.isFlexible })}
              className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-colors ${
                item.isFlexible
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  : 'bg-slate-800 text-slate-400 hover:text-slate-300'
              }`}
              title={item.isFlexible ? 'Flexible segment: can be adjusted during delays' : 'Fixed segment: schedule calculates around this duration'}
            >
              {item.isFlexible ? 'FLEXIBLE' : 'FIXED'}
            </button>
          </div>

          {/* Right: Duration inputs & actions */}
          <div className="flex items-center gap-2 self-end sm:self-auto flex-wrap">
            {depth > 0 && parent && (
              <span className="text-[10px] text-blue-300 font-mono px-1.5 py-0.5 rounded bg-blue-950/60 border border-blue-500/20 hidden sm:inline" title="Intelligence rule: Sub-segment cannot exceed main segment available time">
                Max: {formatDurationHuman(maxAllowedForThisChild)}
              </span>
            )}

            {/* Duration Input in Minutes & Seconds */}
            <div className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#060A14] border border-[#1C2B48] font-mono text-xs">
              <Clock className="w-3.5 h-3.5 text-blue-400 mr-1" />
              <input
                type="number"
                min="0"
                max="999"
                value={durationMinutes}
                onChange={(e) => {
                  const m = Math.max(0, parseInt(e.target.value) || 0);
                  const targetSec = m * 60 + durationSeconds;
                  handleUpdateItem(item.id, { plannedDuration: targetSec });
                }}
                className="w-10 bg-transparent text-right text-white focus:outline-none"
              />
              <span className="text-slate-500">m</span>
              <input
                type="number"
                min="0"
                max="59"
                value={durationSeconds}
                onChange={(e) => {
                  const s = Math.max(0, Math.min(59, parseInt(e.target.value) || 0));
                  const targetSec = durationMinutes * 60 + s;
                  handleUpdateItem(item.id, { plannedDuration: targetSec });
                }}
                className="w-7 bg-transparent text-right text-white focus:outline-none"
              />
              <span className="text-slate-500">s</span>
            </div>

            {/* Per-Item Controls Drawer Toggle */}
            <button
              onClick={() => {
                if (editingDrawerId === item.id) {
                  setEditingDrawerId(null);
                } else {
                  setEditingDrawerId(item.id);
                }
              }}
              className={`p-1.5 rounded-xl border text-xs transition-colors ${
                isDrawerOpen
                  ? 'bg-blue-600 text-white border-blue-500 shadow-md'
                  : 'text-slate-400 hover:text-white bg-[#060A14] border-[#1C2B48]'
              }`}
              title="Configure the time-up alert for this programme item"
            >
              <Sliders className="w-3.5 h-3.5" />
            </button>

            {/* Insert Next Activity right below this row (e.g. insert C under B) */}
            <button
              type="button"
              onClick={() => handleAddNextAfter(item.id, 'segment')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-blue-200 hover:text-white bg-blue-600/15 hover:bg-blue-600/30 border border-blue-500/30 text-[11px] font-bold transition-colors"
              title="Create next activity directly below this item"
            >
              <ListPlus className="w-3.5 h-3.5" />
              <span>Next</span>
            </button>

            {/* WordPress-style Quick Hierarchy Level Buttons (Complement drag right/left) */}
            {depth > 0 && (
              <button
                type="button"
                onClick={() => executeHierarchyTransition(item.id, item.id, 'outdent')}
                className="px-2 py-1.5 rounded-xl text-[10px] font-bold bg-emerald-950/50 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-500/30 transition-colors"
                title="Promote this item up one level (or drag left)"
              >
                ← Out
              </button>
            )}
            {index > 0 && (
              <button
                type="button"
                onClick={() => executeHierarchyTransition(item.id, item.id, 'indent')}
                className="px-2 py-1.5 rounded-xl text-[10px] font-bold bg-indigo-950/60 hover:bg-indigo-900/70 text-indigo-300 border border-indigo-500/30 transition-colors"
                title="Make this a Sub-Activity under the item above (or drag right)"
              >
                → Sub
              </button>
            )}

            {/* Nest Sub-Activity inside this item */}
            <button
              type="button"
              onClick={() => handleAddItem('segment', item.id)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-slate-300 hover:text-white bg-[#060A14] hover:bg-white/10 border border-[#1C2B48] text-[11px] font-bold transition-colors"
              title="Add nested sub-activity inside this activity"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Sub</span>
            </button>

            {/* Move Up / Down (Requirement 6) */}
            {depth === 0 && (
              <div className="flex items-center">
                <button
                  disabled={index === 0}
                  onClick={() => handleMove(index, 'up')}
                  className="p-1 text-slate-400 hover:text-white disabled:opacity-20"
                  title="Move Up"
                >
                  <MoveUp className="w-3.5 h-3.5" />
                </button>
                <button
                  disabled={index === items.length - 1}
                  onClick={() => handleMove(index, 'down')}
                  className="p-1 text-slate-400 hover:text-white disabled:opacity-20"
                  title="Move Down"
                >
                  <MoveDown className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Delete Item with Confirmation (Requirement 17) */}
            <button
              onClick={() => setItemToDelete({ id: item.id, name: item.name })}
              className="p-1.5 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
              title="Delete Item"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Focused time-up behaviour — no warning or speaker/operator fields. */}
        {isDrawerOpen && (
          <div 
            className="p-5 rounded-2xl bg-[#070D1A] border border-[#1C2B48] space-y-4 text-xs animate-in fade-in duration-150"
            style={{ marginLeft: `${depth * 28 + 12}px` }}
          >
            <div className="flex items-center justify-between border-b border-[#1C2B48] pb-3">
              <div>
                <div className="font-bold text-white">Time-up alert</div>
                <div className="mt-0.5 text-[10px] text-slate-500">Choose what happens only when this item reaches 00:00.</div>
              </div>

              <button
                onClick={() => setEditingDrawerId(null)}
                className="text-slate-500 hover:text-white font-semibold"
              >
                Close Settings
              </button>
            </div>

            <div className="space-y-4">
                {/* Inherited Event General Sound & Voice Setting Indicator */}
                <div className="flex items-center justify-between p-3 rounded-xl bg-[#060A14] border border-[#1C2B48] text-xs">
                  <div className="flex items-center gap-2">
                    <Volume2 className="w-4 h-4 text-amber-400" />
                    <div>
                      <span className="font-bold text-slate-300">General Event Audio: </span>
                      <span className="text-amber-400 font-bold uppercase">{soundMode.replace('_', ' ')}</span>
                      <span className="text-slate-500 mx-1.5">·</span>
                      <span className="text-slate-300 font-mono capitalize">{bellTone.replace('_', ' ')}</span>
                      <span className="text-slate-500 mx-1.5">·</span>
                      <span className="text-indigo-400 font-bold uppercase">{voiceMode.toUpperCase()}</span>
                    </div>
                  </div>
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">
                    Controlled Event-Wide
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-[#0B1328] border border-[#1C2B48] space-y-3">
                  <div className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                    At 00:00
                  </div>

                  <div className="grid grid-cols-1 gap-3">
                    <div>
                      <span className="block text-[10px] font-semibold text-slate-400 mb-1">Time Up Action</span>
                      <select
                        value={item.timeUpAction || 'sound_and_voice'}
                        onChange={(e) => handleUpdateItem(item.id, { timeUpAction: e.target.value as any })}
                        className="w-full bg-[#060A14] border border-[#1C2B48] rounded-lg px-2 py-1 text-white text-xs"
                      >
                        <option value="display_only">Display Only</option>
                        <option value="sound">Sound Only</option>
                        <option value="voice">Voice Only</option>
                        <option value="sound_and_voice">Sound + Voice</option>
                        <option value="recorded">Recorded Voice</option>
                        <option value="sound_and_recorded">Sound + Recorded</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

          </div>
        )}

        {/* Intelligent Sub-Segment Allocation Indicator */}
        {hasChildren && (() => {
          const remaining = Math.max(0, item.plannedDuration - subTotal);
          const percent = Math.min(100, Math.round((subTotal / Math.max(1, item.plannedDuration)) * 100));

          return (
            <div
              className="p-3 rounded-2xl bg-[#070E20] border border-[#162744] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              style={{ marginLeft: `${depth * 28 + 20}px` }}
            >
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Sub-Activity Allocation:</span>
                <span className={`font-mono font-bold ${subTotal > item.plannedDuration ? 'text-red-400' : remaining === 0 ? 'text-emerald-400' : 'text-blue-400'}`}>
                  {formatDurationHuman(subTotal)} / {formatDurationHuman(item.plannedDuration)} ({percent}%)
                </span>
                {remaining > 0 ? (
                  <span className="text-[11px] font-mono text-slate-400">({formatDurationHuman(remaining)} free)</span>
                ) : (
                  <span className="text-[11px] font-bold text-emerald-400">✓ Fully Allocated</span>
                )}
              </div>

              {remaining > 0 && (
                <button
                  type="button"
                  onClick={() => handleAddItem('segment', item.id)}
                  className="self-start sm:self-auto flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-600/20 text-blue-300 hover:bg-blue-600/30 border border-blue-500/30 text-[11px] font-bold transition-colors"
                >
                  <Plus className="w-3 h-3" />
                  <span>Allocate Remaining ({formatDurationHuman(remaining)})</span>
                </button>
              )}
            </div>
          );
        })()}

        {/* Render Children (Unlimited Nesting) */}
        {hasChildren && isExpanded && item.children && (
          <div className="space-y-2">
            {item.children.map((child, cIdx) => 
              renderItemRow(child, cIdx, depth + 1)
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6 animate-in fade-in duration-200">
      {/* Dynamic Intelligence Toast Banner */}
      {intelligenceNotice && (
        <div className="p-3.5 rounded-2xl bg-blue-950/90 border border-blue-500/50 shadow-xl text-blue-200 text-xs flex items-center justify-between gap-3 animate-fade-in">
          <div className="flex items-center gap-2 font-medium">
            <span className="px-2 py-0.5 rounded bg-blue-600 text-white font-mono text-[10px] font-bold uppercase tracking-wider">Intelligence</span>
            <span>{intelligenceNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setIntelligenceNotice(null)}
            className="text-blue-300 hover:text-white font-bold text-sm px-1.5"
          >
            ×
          </button>
        </div>
      )}
      {/* Top Header & Actions Bar (Requirement 16, 17, 18) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#1C2B48] pb-5">
        <div className="flex items-center gap-3">
          <button
            onClick={handleDiscardClick}
            className="p-2.5 rounded-xl bg-[#0B1328] hover:bg-[#152238] text-slate-300 border border-[#1C2B48] transition-colors"
            title="Return without saving changes"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl font-black text-white tracking-tight">
              {initialEvent ? 'Edit Event Programme' : 'Create New Event Programme'}
            </h1>
            <p className="text-xs text-slate-400">
              Set the event details, choose how it advances, and build the timed programme.
            </p>
          </div>
        </div>

        {/* Core Working Buttons: Discard, Calculate, Save, Start */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {/* DISCARD BUTTON (Requirement 16) */}
          <button
            onClick={handleDiscardClick}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 transition-colors"
            title="Cancel changes and restore last saved version"
          >
            <RotateCcw className="w-3.5 h-3.5 text-rose-400" />
            <span>Discard</span>
          </button>

          {/* CALCULATE TIME BUTTON (Requirement 12-15) */}
          <button
            onClick={() => setIsCalculatorOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 transition-colors"
            title="Open time allocation balancer for this schedule"
          >
            <Calculator className="w-3.5 h-3.5 text-emerald-400" />
            <span>Calculate Time</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSmartImportOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-indigo-200 bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/35 transition-colors"
            title="Copy AI Prompt or paste raw schedule text to fill this programme"
          >
            <Sparkles className="w-3.5 h-3.5 text-indigo-300" />
            <span>AI Prompt / Paste</span>
          </button>

          <button type="button" onClick={() => setIsExportOpen(true)} className="rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-2 text-xs font-bold text-blue-200">Generate Programme</button>

          {/* SAVE PROGRAMME BUTTON */}
          <button
            onClick={handleSave}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-slate-200 bg-[#152238] hover:bg-[#1E2E4A] border border-[#1E2E4A] transition-colors"
          >
            <Save className="w-3.5 h-3.5 text-blue-400" />
            <span>Save Programme</span>
          </button>

          {/* SAVE & START RUN BUTTON */}
          <button
            onClick={handleSaveAndRun}
            className="flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 shadow-md shadow-blue-500/30 transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Save & Start Live</span>
          </button>
        </div>
      </div>

      {/* Metadata Form */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 bg-[#0B1328] p-5 rounded-2xl border border-[#1C2B48]">
        <div className="sm:col-span-2">
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
            Event Title
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full bg-[#060A14] border border-[#1C2B48] rounded-xl px-3.5 py-2 text-sm text-white font-bold focus:border-blue-500 focus:outline-none"
            placeholder="e.g. Sunday Worship Service, Workers Meeting"
          />
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
            Date
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full bg-[#060A14] border border-[#1C2B48] rounded-xl px-3.5 py-2 text-sm text-white font-mono focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-col justify-end">
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
            Clock Format
          </label>
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#1C2B48] bg-[#060A14] p-1">
            <button
              type="button"
              onClick={() => setClockFormat('12h')}
              className={`rounded-lg px-2 py-1.5 text-xs font-bold transition-colors ${clockFormat === '12h' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
            >
              12-Hour (AM/PM)
            </button>
            <button
              type="button"
              onClick={() => setClockFormat('24h')}
              className={`rounded-lg px-2 py-1.5 text-xs font-bold transition-colors ${clockFormat === '24h' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
            >
              24-Hour
            </button>
          </div>
        </div>

        <div className="sm:col-span-2">
          <ClockTimeInput
            label="Start Time (optional)"
            ariaLabel="Start time"
            value={startTime}
            clockFormat={clockFormat}
            onChange={setStartTime}
            placeholder={clockFormat === '12h' ? '09:00 AM' : '09:00'}
          />
        </div>

        <div className="sm:col-span-2">
          <ClockTimeInput
            label="End Time (optional)"
            ariaLabel="End time"
            value={targetEndTime}
            clockFormat={clockFormat}
            onChange={setTargetEndTime}
            placeholder={clockFormat === '12h' ? '11:00 AM' : '11:00'}
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs text-slate-400">
              <input type="checkbox" checked={targetEndNextDay} onChange={e => setTargetEndNextDay(e.target.checked)} />
              Next day
            </label>
            {clockFormat === '12h' && startTime && targetEndTime && (() => {
              try {
                const s = normalizeClock(startTime);
                const e = normalizeClock(targetEndTime);
                const sh = Number(s.split(':')[0]);
                const eh = Number(e.split(':')[0]);
                if (sh >= 7 && sh <= 12 && eh < sh && eh >= 1 && eh <= 11 && !targetEndNextDay) {
                  return (
                    <button
                      type="button"
                      onClick={() => setTargetEndTime(`${String(eh + 12).padStart(2, '0')}:${e.split(':')[1]}`)}
                      className="text-[11px] font-bold text-amber-300 underline hover:text-amber-200"
                    >
                      Did you mean {eh}:{e.split(':')[1]} PM? Switch to PM
                    </button>
                  );
                }
              } catch {}
              return null;
            })()}
          </div>
        </div>

        <div className="sm:col-span-3">
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
            General Notes
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full bg-[#060A14] border border-[#1C2B48] rounded-xl px-3.5 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
            placeholder="e.g. Stage instructions"
          />
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
            Run Progression
          </label>
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#1C2B48] bg-[#060A14] p-1">
            <button
              type="button"
              onClick={() => setRunMode('continuous')}
              className={`rounded-lg px-2 py-1.5 text-[11px] font-bold transition-colors ${runMode === 'continuous' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'}`}
            >
              Continuous
            </button>
            <button
              type="button"
              onClick={() => setRunMode('approval')}
              className={`rounded-lg px-2 py-1.5 text-[11px] font-bold transition-colors ${runMode === 'approval' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
            >
              Approval
            </button>
          </div>
          <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500">
            {runMode === 'continuous' ? 'Moves to the next item automatically.' : 'Waits for you at 00:00.'}
          </p>
        </div>
      </div>

      <section aria-label="Programme time budget" className="rounded-2xl border border-blue-500/30 bg-[#0B1328] p-4 text-sm">
        <h2 className="font-bold text-white">Programme time budget</h2>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-slate-300">
          <span>Window: {budget.windowSeconds === null ? 'No clock limit' : formatDurationHuman(budget.windowSeconds)}</span>
          <span>Fixed: {formatDurationHuman(budget.fixedSeconds)}</span>
          <span>Flexible assigned: {formatDurationHuman(budget.flexibleSeconds)}</span>
          <span>Total assigned: {formatDurationHuman(budget.assignedSeconds)}</span>
          {budget.unallocatedSeconds !== null && <strong className={budget.unallocatedSeconds < 0 ? 'text-red-300' : 'text-emerald-300'}>{budget.unallocatedSeconds < 0 ? 'Over by' : 'Unallocated'}: {formatDurationHuman(Math.abs(budget.unallocatedSeconds))}</strong>}
        </div>
        {budgetError && <p role="alert" className="mt-2 text-red-300">{budgetError}</p>}
        {budget.windowSeconds !== null && budget.fixedSeconds > budget.windowSeconds && <p role="alert" className="mt-2 text-red-300">Fixed activities exceed the clock window. Increase the window or correct a fixed duration before allocating flexible time.</p>}
        {targetEndTime && !startTime && <p className="mt-2 text-amber-200">Enter a planned start to calculate the full programme budget. An end time alone can guide the live run.</p>}
      </section>

      {/* General Event Audio & Alert Settings (One Master Control) */}
      <div className="bg-[#0B1328] p-5 rounded-2xl border border-[#1C2B48] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#1C2B48] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Volume2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <span>General Event Sound & Voice Settings</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 font-semibold uppercase">
                  Single Event Control
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                General audio sound, bell tone, and voice settings for this event (applies to all segments).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => AudioEngine.playTone(bellTone, 'medium')}
            className="self-start sm:self-auto flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#152238] hover:bg-[#1E2E4A] border border-[#1E2E4A] text-xs font-semibold text-amber-300 hover:text-amber-200 transition-colors shadow-sm"
            title="Preview chosen bell tone"
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Test Bell Tone</span>
          </button>
        </div>

        {(() => {
          const isSoundOn = soundMode !== 'off';
          const isVoiceOn = voiceMode !== 'off';
          const currentAudioMode = (isSoundOn && isVoiceOn)
            ? 'both'
            : (isSoundOn && !isVoiceOn)
            ? 'ringtone_only'
            : (!isSoundOn && isVoiceOn)
            ? 'voice_only'
            : 'none';

          return (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Alert Mode at 00:00 (Time Over)
                </label>
                <select
                  value={currentAudioMode}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'ringtone_only') {
                      setSoundMode('bell_only');
                      setVoiceMode('off');
                    } else if (val === 'voice_only') {
                      setSoundMode('off');
                      setVoiceMode('tts');
                    } else if (val === 'both') {
                      setSoundMode('bell_only');
                      setVoiceMode('tts');
                    } else {
                      setSoundMode('off');
                      setVoiceMode('off');
                    }
                  }}
                  className="w-full bg-[#060A14] border border-[#1C2B48] rounded-xl px-3 py-2 text-xs text-white font-semibold focus:border-blue-500 focus:outline-none"
                >
                  <option value="ringtone_only">Ringtone Only (No Voice)</option>
                  <option value="voice_only">Voice Only (No Ringtone)</option>
                  <option value="both">Both (Ringtone + Voice)</option>
                  <option value="none">None (Silent)</option>
                </select>
                <p className="mt-1 text-[10px] text-slate-500">
                  Alert plays only when allocated time and grace are up. No warning ringing tone.
                </p>
              </div>

              {(currentAudioMode === 'ringtone_only' || currentAudioMode === 'both') ? (
                <RingingTonePicker value={bellTone} onChange={setBellTone} />
              ) : (
                <div className="p-3 rounded-xl bg-[#060A14] border border-[#1C2B48] flex items-center text-xs text-slate-400">
                  <span>Ringtone is muted for this event.</span>
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* Programme Structure Timeline */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-bold text-white tracking-tight">Programme Timeline</h2>
            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-[#0B1328] border border-[#1C2B48] text-xs font-mono text-slate-300">
              <Clock className="w-3.5 h-3.5 text-blue-400" />
              <span>Total: <strong>{formatDurationHuman(totalPlannedSec)}</strong></span>
              <span className="text-slate-500">·</span>
              <span>{totalSegmentsCount} activities</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => handleAddItem('segment')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 shadow-md transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Activity</span>
            </button>

            <button
              onClick={() => handleAddItem('transition')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-blue-300 bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 transition-colors"
              title="Add stage or class movement transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Transition</span>
            </button>
          </div>
        </div>

        {/* Item Rows Container */}
        <div className="space-y-3">
          {items.map((item, index) => renderItemRow(item, index, 0))}
        </div>
      </div>

      {isExportOpen && <ProgrammeExportModal event={{ id: initialEvent?.id || 'draft', name: name.trim() || 'Event Programme', date, startTime: startTime.trim() ? (() => { try { return normalizeClock(startTime); } catch { return undefined; } })() : undefined, targetEndTime: targetEndTime.trim() ? (() => { try { return normalizeClock(targetEndTime); } catch { return undefined; } })() : undefined, notes, runMode, items, createdAt: initialEvent?.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() }} onClose={() => setIsExportOpen(false)} />}

      <SmartProgrammeImportModal
        isOpen={isSmartImportOpen}
        onClose={() => setIsSmartImportOpen(false)}
        onSavedOnly={(evt) => {
          setName(evt.name);
          setDate(evt.date);
          setStartTime(evt.startTime || '');
          setTargetEndTime(evt.targetEndTime || '');
          setRunMode(evt.runMode || 'approval');
          setItems(evt.items);
          showNotice(`Loaded “${evt.name}” (${evt.items.length} activities) into builder.`);
        }}
        onSavedAndExportImage={(evt) => {
          setName(evt.name);
          setDate(evt.date);
          setStartTime(evt.startTime || '');
          setTargetEndTime(evt.targetEndTime || '');
          setRunMode(evt.runMode || 'approval');
          setItems(evt.items);
          setIsExportOpen(true);
        }}
        onSavedAndEditInBuilder={(evt) => {
          setName(evt.name);
          setDate(evt.date);
          setStartTime(evt.startTime || '');
          setTargetEndTime(evt.targetEndTime || '');
          setRunMode(evt.runMode || 'approval');
          setItems(evt.items);
        }}
      />

      {/* Discard Confirmation Modal (Requirement 16) */}
      <ConfirmModal
        isOpen={isDiscardModalOpen}
        title="Discard changes?"
        message="Are you sure you want to discard your edits? All unsaved modifications will be reverted and will not be saved."
        confirmText="Discard Changes"
        cancelText="Keep Editing"
        variant="warning"
        onConfirm={handleConfirmDiscard}
        onCancel={() => setIsDiscardModalOpen(false)}
      />

      {/* Delete Item Confirmation Modal (Requirement 17) */}
      <ConfirmModal
        isOpen={Boolean(itemToDelete)}
        title={`Delete "${itemToDelete?.name}"?`}
        message="Are you sure you want to remove this activity from the programme timeline?"
        confirmText="Delete Activity"
        cancelText="Cancel"
        variant="danger"
        onConfirm={confirmDeleteItem}
        onCancel={() => setItemToDelete(null)}
      />

      {/* Parent Time Overflow Choice Modal (When Nesting Sub-Activity Exceeds Parent Allowance) */}
      {hierarchyOverflowModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Resolve nested activity time overflow"
          className="fixed inset-0 z-[150] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-amber-500/40 bg-[#0A1120] p-6 text-white shadow-2xl space-y-4">
            <div>
              <h3 className="text-lg font-black uppercase tracking-tight text-amber-300">
                Sub-Activity Exceeds Parent Time
              </h3>
              <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                <strong>“{hierarchyOverflowModal.dragName}”</strong> ({formatDurationHuman(hierarchyOverflowModal.dragDuration)}) cannot fit inside{' '}
                <strong>“{hierarchyOverflowModal.targetParentName}”</strong> ({formatDurationHuman(hierarchyOverflowModal.targetParentDuration)} total,{' '}
                {formatDurationHuman(hierarchyOverflowModal.remainingInParent)} remaining).
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Should TIMEFLOW automatically cap this sub-activity or expand the parent to fit?
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              {hierarchyOverflowModal.remainingInParent >= Math.max(1, hierarchyOverflowModal.minRequiredForDragChildren) ? (
                <button
                  type="button"
                  onClick={() =>
                    executeHierarchyTransition(
                      hierarchyOverflowModal.dragId,
                      hierarchyOverflowModal.dropTargetId,
                      hierarchyOverflowModal.intent,
                      'cap'
                    )
                  }
                  className="w-full rounded-2xl bg-amber-500 hover:bg-amber-400 px-4 py-3 text-left text-xs font-black text-black transition-colors"
                >
                  Auto-Cap “{hierarchyOverflowModal.dragName}” to {formatDurationHuman(hierarchyOverflowModal.remainingInParent)}
                  <span className="block text-[11px] font-semibold opacity-80">
                    Keeps parent “{hierarchyOverflowModal.targetParentName}” at {formatDurationHuman(hierarchyOverflowModal.targetParentDuration)}.
                  </span>
                </button>
              ) : (
                <div className="rounded-2xl border border-slate-700 bg-slate-900/70 px-4 py-2.5 text-[11px] text-slate-400">
                  Auto-Cap unavailable: 0s unallocated remains in “{hierarchyOverflowModal.targetParentName}”.
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  executeHierarchyTransition(
                    hierarchyOverflowModal.dragId,
                    hierarchyOverflowModal.dropTargetId,
                    hierarchyOverflowModal.intent,
                    'expand'
                  )
                }
                className="w-full rounded-2xl bg-blue-600 hover:bg-blue-500 px-4 py-3 text-left text-xs font-black text-white transition-colors"
              >
                Auto-Expand “{hierarchyOverflowModal.targetParentName}” to{' '}
                {formatDurationHuman(hierarchyOverflowModal.existingChildrenSum + hierarchyOverflowModal.dragDuration)}
                <span className="block text-[11px] font-semibold text-blue-100/80">
                  Keeps full {formatDurationHuman(hierarchyOverflowModal.dragDuration)} on “{hierarchyOverflowModal.dragName}”.
                </span>
              </button>

              <button
                type="button"
                onClick={() => setHierarchyOverflowModal(null)}
                className="w-full rounded-2xl border border-slate-700 bg-transparent hover:bg-white/5 px-4 py-2.5 text-xs font-bold text-slate-300"
              >
                Cancel &amp; Keep Current Layout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Embedded Schedule Calculator Modal (Requirement 12-15) */}
      {isCalculatorOpen && (
        <TimeAllocationCalculatorModal
          isOpen={isCalculatorOpen}
          initialTotalMinutes={Math.max(1, Math.ceil((budget.windowSeconds ?? totalPlannedSec) / 60))}
          initialItems={flattenProgrammeTree(items).map(i => ({
            id: i.id,
            name: i.name,
            durationSeconds: i.plannedDuration,
            isFixed: !i.isFlexible,
            weight: 1
          }))}
          onClose={() => setIsCalculatorOpen(false)}
          onApplyCalculatedItems={(calculatedItems) => {
            const applyAllocation = (list: ProgrammeItem[]): ProgrammeItem[] => list.map(item => {
              if (item.children?.length) {
                const children = applyAllocation(item.children);
                return { ...item, children, plannedDuration: children.reduce((sum, child) => sum + child.plannedDuration, 0) };
              }
              const matched = calculatedItems.find(ci => ci.id === item.id);
              if (matched) {
                return {
                  ...item,
                  plannedDuration: matched.durationSeconds,
                  isFlexible: !matched.isFixed
                };
              }
              return item;
            });
            setItems(applyAllocation(items));
            setIsCalculatorOpen(false);
          }}
        />
      )}
    </div>
  );
};
