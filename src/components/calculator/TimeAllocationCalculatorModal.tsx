import React, { useState } from 'react';
import { X, Calculator, Lock, Unlock, Check, Plus, Trash2 } from 'lucide-react';
import { TimeAllocationCalculatorService } from '../../services/allocationCalculator';
import { TimeAllocationItem, AllocationDistributionMode } from '../../types';

interface TimeAllocationCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialItems?: TimeAllocationItem[];
  initialTotalMinutes?: number;
  onApplyCalculatedItems?: (updatedItems: { id: string; name: string; durationSeconds: number; isFixed: boolean }[]) => void;
}

export const TimeAllocationCalculatorModal: React.FC<TimeAllocationCalculatorModalProps> = ({
  isOpen,
  onClose,
  initialItems,
  initialTotalMinutes = 60,
  onApplyCalculatedItems
}) => {
  const [totalMinutes, setTotalMinutes] = useState<number>(initialTotalMinutes);
  const [distributionMode, setDistributionMode] = useState<AllocationDistributionMode>('equal');
  const [applyError, setApplyError] = useState('');

  const [items, setItems] = useState<TimeAllocationItem[]>(
    initialItems && initialItems.length > 0
      ? initialItems
      : [
          { id: '1', name: 'Opening Prayer', isFixed: true, durationSeconds: 180, weight: 1 },
          { id: '2', name: 'Announcements', isFixed: true, durationSeconds: 300, weight: 1 },
          { id: '3', name: 'Introduction', isFixed: true, durationSeconds: 120, weight: 1 },
          { id: '4', name: 'Topic 1 Discussion', isFixed: false, durationSeconds: 300, weight: 1 },
          { id: '5', name: 'Topic 2 Discussion', isFixed: false, durationSeconds: 300, weight: 1 },
          { id: '6', name: 'Topic 3 Discussion', isFixed: false, durationSeconds: 300, weight: 1 },
          { id: '7', name: 'Group Review', isFixed: false, durationSeconds: 300, weight: 1 },
          { id: '8', name: 'Q & A Forum', isFixed: false, durationSeconds: 300, weight: 2 },
          { id: '9', name: 'Action Items', isFixed: false, durationSeconds: 300, weight: 1 },
          { id: '10', name: 'Summary & Wrap-up', isFixed: false, durationSeconds: 300, weight: 1 },
          { id: '11', name: 'Closing Remarks', isFixed: false, durationSeconds: 300, weight: 1 }
        ]
  );

  const [newItemName, setNewItemName] = useState<string>('');

  if (!isOpen) return null;

  const totalDurationSeconds = totalMinutes * 60;
  const calculation = TimeAllocationCalculatorService.calculate(
    totalDurationSeconds,
    items,
    distributionMode
  );

  const toggleItemFixed = (id: string) => {
    setItems(prev => prev.map(item => {
      if (item.id === id) {
        return { ...item, isFixed: !item.isFixed };
      }
      return item;
    }));
  };

  const updateItemDuration = (id: string, mins: number) => {
    setItems(prev => prev.map(item => {
      if (item.id === id) {
        return { ...item, durationSeconds: Math.max(30, mins * 60) };
      }
      return item;
    }));
  };

  const updateItemWeight = (id: string, weight: number) => {
    setItems(prev => prev.map(item => {
      if (item.id === id) {
        return { ...item, weight: Math.max(1, weight) };
      }
      return item;
    }));
  };

  const removeItem = (id: string) => {
    setItems(prev => prev.filter(i => i.id !== id));
  };

  const addNewItem = () => {
    if (!newItemName.trim()) return;
    const item: TimeAllocationItem = {
      id: `item-${Date.now()}`,
      name: newItemName.trim(),
      isFixed: false,
      durationSeconds: 300,
      weight: 1
    };
    setItems(prev => [...prev, item]);
    setNewItemName('');
  };

  const handleApply = () => {
    if (calculation.fixedDurationSeconds > totalDurationSeconds) {
      setApplyError(`Fixed activities exceed the total by ${TimeAllocationCalculatorService.formatSeconds(calculation.fixedDurationSeconds - totalDurationSeconds)}.`);
      return;
    }
    if (calculation.items.some(item => item.assignedSeconds < 1)) {
      setApplyError('Each activity needs at least one second. Increase the total or reduce fixed allocations.');
      return;
    }
    if (calculation.items.reduce((sum, item) => sum + item.assignedSeconds, 0) !== totalDurationSeconds) {
      setApplyError('Allocated activities do not exactly fill the selected time window. Correct the amounts before applying.');
      return;
    }
    if (onApplyCalculatedItems && initialItems && (items.length !== initialItems.length || items.some(item => !initialItems.some(initial => initial.id === item.id)))) {
      setApplyError('Add or remove activities in Programme Builder first. The calculator only changes existing activity durations.');
      return;
    }
    const calculatedResult = calculation.items.map(res => ({
      id: res.id,
      name: res.name,
      durationSeconds: res.assignedSeconds,
      isFixed: res.isFixed
    }));

    if (onApplyCalculatedItems) {
      onApplyCalculatedItems(calculatedResult);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm select-none">
      <div className="bg-[#0E1526] border border-white/10 rounded-3xl w-full max-w-4xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-emerald-600/20 border border-emerald-500/30 text-emerald-400">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white tracking-tight flex items-center gap-2">
                Time Allocation Calculator
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  SMART BALANCER
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Lock fixed segments (prayers, announcements), calculate remaining time, and distribute equally or proportionally.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6 overflow-y-auto">
          {/* Top Parameters Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 p-4 rounded-2xl bg-white/5 border border-white/10">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Total Duration
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  max="600"
                  value={totalMinutes}
                  onChange={(e) => setTotalMinutes(Math.max(1, parseInt(e.target.value) || 0))}
                  className="w-24 bg-black/50 border border-white/15 rounded-xl px-3 py-1.5 text-white font-mono font-bold text-base outline-none focus:border-emerald-500"
                />
                <span className="text-xs font-semibold text-slate-300">Minutes</span>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Fixed Time
              </label>
              <div className="text-lg font-mono font-black text-amber-400">
                {TimeAllocationCalculatorService.formatSeconds(calculation.fixedDurationSeconds)}
              </div>
              <div className="text-[10px] text-slate-400">Locked duration</div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Remaining Time
              </label>
              <div className="text-lg font-mono font-black text-emerald-400">
                {TimeAllocationCalculatorService.formatSeconds(calculation.remainingDurationSeconds)}
              </div>
              <div className="text-[10px] text-slate-400">For {calculation.remainingItemsCount} dynamic activities</div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Equal Allocation
              </label>
              <div className="text-lg font-mono font-black text-blue-400">
                {TimeAllocationCalculatorService.formatSeconds(calculation.equalPerItemSeconds)}
                <span className="text-xs font-normal text-slate-400 ml-1">each</span>
              </div>
              <div className="text-[10px] text-slate-400">Available per item</div>
            </div>
          </div>

          {/* Mode Tabs */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center bg-black/40 p-1 rounded-2xl border border-white/10 text-xs">
              <button
                onClick={() => setDistributionMode('equal')}
                className={`px-4 py-2 rounded-xl font-bold transition-all ${
                  distributionMode === 'equal'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Distribute Equally
              </button>
              <button
                onClick={() => setDistributionMode('proportional')}
                className={`px-4 py-2 rounded-xl font-bold transition-all ${
                  distributionMode === 'proportional'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Proportional (Weighted)
              </button>
              <button
                onClick={() => setDistributionMode('manual')}
                className={`px-4 py-2 rounded-xl font-bold transition-all ${
                  distributionMode === 'manual'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Manual Distribution
              </button>
            </div>

            <div className="text-xs text-slate-400 hidden sm:block">
              Click <Lock className="inline w-3 h-3 text-amber-400 mx-0.5" /> to lock fixed sections
            </div>
          </div>

          {/* Items Table */}
          <div className="border border-white/10 rounded-2xl overflow-hidden bg-black/20">
            <div className="grid grid-cols-12 bg-white/5 px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-white/10">
              <div className="col-span-1">Lock</div>
              <div className="col-span-5">Activity Title</div>
              <div className="col-span-2 text-center">Weight</div>
              <div className="col-span-3 text-right">Calculated Time</div>
              <div className="col-span-1 text-right">Del</div>
            </div>

            <div className="divide-y divide-white/5 max-h-72 overflow-y-auto">
              {calculation.items.map((calcItem) => {
                const rawItem = items.find(i => i.id === calcItem.id);
                return (
                  <div
                    key={calcItem.id}
                    className={`grid grid-cols-12 items-center px-4 py-2 text-xs transition-colors ${
                      calcItem.isFixed ? 'bg-amber-950/15' : 'hover:bg-white/5'
                    }`}
                  >
                    {/* Fixed Lock Toggle */}
                    <div className="col-span-1">
                      <button
                        onClick={() => toggleItemFixed(calcItem.id)}
                        className={`p-1.5 rounded-lg transition-colors ${
                          calcItem.isFixed
                            ? 'text-amber-400 bg-amber-400/10 hover:bg-amber-400/20'
                            : 'text-slate-500 hover:text-slate-300'
                        }`}
                        title={calcItem.isFixed ? 'Locked Fixed Duration' : 'Dynamic Auto-balanced'}
                      >
                        {calcItem.isFixed ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    {/* Name */}
                    <div className="col-span-5 font-semibold text-white truncate pr-2">
                      <span>{calcItem.name}</span>
                      {calcItem.isFixed && (
                        <span className="ml-2 text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">
                          FIXED
                        </span>
                      )}
                    </div>

                    {/* Weight (for proportional) */}
                    <div className="col-span-2 text-center">
                      {!calcItem.isFixed && distributionMode === 'proportional' ? (
                        <input
                          type="number"
                          min="1"
                          max="10"
                          value={rawItem?.weight ?? 1}
                          onChange={(e) => updateItemWeight(calcItem.id, parseInt(e.target.value) || 1)}
                          className="w-12 bg-black/60 border border-white/10 rounded px-1.5 py-0.5 text-center text-white font-mono text-xs"
                        />
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </div>

                    {/* Calculated Time & Manual input */}
                    <div className="col-span-3 text-right">
                      {calcItem.isFixed || distributionMode === 'manual' ? (
                        <div className="flex items-center justify-end gap-1">
                          <input
                            type="number"
                            min="1"
                            max="200"
                            value={Math.round(calcItem.assignedSeconds / 60)}
                            onChange={(e) => updateItemDuration(calcItem.id, parseInt(e.target.value) || 1)}
                            className="w-14 bg-black/60 border border-white/10 rounded px-1.5 py-0.5 text-right font-mono font-bold text-xs text-white"
                          />
                          <span className="text-slate-400 text-[10px]">m</span>
                        </div>
                      ) : (
                        <span className="font-mono font-bold text-emerald-400 text-sm">
                          {TimeAllocationCalculatorService.formatSeconds(calcItem.assignedSeconds)}
                        </span>
                      )}
                    </div>

                    {/* Remove */}
                    <div className="col-span-1 text-right">
                      <button
                        onClick={() => removeItem(calcItem.id)}
                        className="p-1 rounded text-slate-600 hover:text-red-400 transition-colors"
                        title="Remove activity"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Add quick item */}
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newItemName}
              onChange={(e) => setNewItemName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addNewItem()}
              placeholder="Add another activity..."
              className="flex-1 bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white text-xs placeholder:text-slate-600 outline-none focus:border-emerald-500"
            />
            <button
              onClick={addNewItem}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
        </div>

        {applyError && <p role="alert" className="px-6 text-sm text-red-300">{applyError}</p>}
        {/* Footer */}
        <div className="px-6 py-4 border-t border-white/10 flex items-center justify-between">
          <div className="text-xs text-slate-400 font-mono">
            Total Allocated: <strong className="text-white">{Math.round(calculation.items.reduce((s, i) => s + i.assignedSeconds, 0) / 60)}m</strong> of {totalMinutes}m
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleApply}
              className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs transition-all shadow-lg hover:shadow-emerald-500/25"
            >
              <Check className="w-4 h-4" />
              <span>Apply Allocation to Events</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
