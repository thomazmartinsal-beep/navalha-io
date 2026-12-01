import React, { useState, useEffect, useRef } from 'react';
import {
  Scissors, Calendar, Users, Shield, Crown, CheckCircle2,
  XCircle, Plus, Minus, Lock, Unlock, LogOut, ArrowLeft,
  Store, Sparkles, Eye, Loader2, Package,
  Trash2, Edit3, Check, TrendingUp, AlertTriangle, ShoppingBag,
  Link2, ExternalLink, Copy, Clock, Phone,
  BarChart3, SlidersHorizontal, ChevronRight, MessageCircle, Megaphone, Search, Webhook,
  Smartphone, Play, Pause, Send, Upload, RefreshCw, UserX, CalendarClock,
  CreditCard, Banknote, QrCode, FileText, Wallet, Key, UserPlus,
  ArrowDownCircle, ArrowUpCircle, RotateCcw, Calculator, ToggleLeft, ToggleRight, Printer
} from 'lucide-react';
import { supabase } from './supabaseClient';
import AgendaCalendarReport from './AgendaCalendarReport';

const COMMERCIAL_WHATSAPP = '5582999362164';
const COMMERCIAL_PHONE_DISPLAY = '(82) 99936-2164';

const BrandLogo = ({
  title = 'NAVALHA',
  badge = '.IO',
  subtitle = 'Gestão & Agendamento Inteligente',
  logoUrl = null,
}) => (
  <div className="flex items-center gap-3 select-none">
    {logoUrl ? (
      <img
        src={logoUrl}
        alt={title}
        className="w-11 h-11 rounded-xl object-cover border border-amber-500/40 shadow-lg bg-zinc-950 shrink-0"
      />
    ) : (
      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-300 via-amber-500 to-amber-600 flex items-center justify-center shadow-lg shadow-amber-500/25 text-zinc-950 font-black ring-1 ring-amber-300/40 shrink-0">
        <Scissors className="w-5 h-5" />
      </div>
    )}
    <div>
      <div className="flex items-center gap-1.5">
        <span className="text-lg font-black tracking-tight text-white uppercase">{title}</span>
        {badge && (
          <span className="text-[10px] font-extrabold tracking-wider px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-400 border border-amber-500/30">
            {badge}
          </span>
        )}
      </div>
      <p className="text-[11px] text-zinc-400 leading-none mt-1">{subtitle}</p>
    </div>
  </div>
);

const TIME_SLOTS = [
  '09:00', '09:40', '10:20', '11:00', '11:40',
  '13:30', '14:10', '14:50', '15:30', '16:10',
  '16:50', '17:30', '18:10', '18:50', '19:30'
];

const WEEK_DAYS_OPTIONS = [
  { id: 1, label: 'Seg' },
  { id: 2, label: 'Ter' },
  { id: 3, label: 'Qua' },
  { id: 4, label: 'Qui' },
  { id: 5, label: 'Sex' },
  { id: 6, label: 'Sáb' },
  { id: 0, label: 'Dom' },
];

const toMinutes = (hhmm) => {
  if (!hhmm || typeof hhmm !== 'string' || !hhmm.includes(':')) return null;
  const parts = hhmm.trim().split(':');
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
};

const fromMinutes = (total) => {
  const h = String(Math.floor(total / 60)).padStart(2, '0');
  const m = String(total % 60).padStart(2, '0');
  return `${h}:${m}`;
};

const getShopSlotsForDate = (shop, dateStr) => {
  if (!shop) return TIME_SLOTS;

  if (dateStr && Array.isArray(shop.working_days)) {
    const [y, m, d] = dateStr.split('-').map(Number);
    if (y && m && d) {
      const weekday = new Date(y, m - 1, d).getDay();
      if (!shop.working_days.includes(weekday)) return [];
    }
  }

  if (!shop.open_time && !shop.close_time && !shop.slot_interval) {
    return TIME_SLOTS;
  }

  const start = toMinutes(shop.open_time || '09:00');
  const end = toMinutes(shop.close_time || '19:30');
  const step = Math.max(10, Number(shop.slot_interval) || 40);
  const lunchStart = toMinutes(shop.lunch_start);
  const lunchEnd = toMinutes(shop.lunch_end);

  if (start === null || end === null || start > end) return TIME_SLOTS;

  const slots = [];
  for (let cur = start; cur <= end; cur += step) {
    const inLunch =
      lunchStart !== null &&
      lunchEnd !== null &&
      lunchEnd > lunchStart &&
      cur >= lunchStart &&
      cur < lunchEnd;
    if (!inLunch) slots.push(fromMinutes(cur));
  }
  return slots;
};

const getBookedTimesForCapacity = ({
  appointments = [],
  barbers = [],
  date,
  selectedBarberId = '',
  ignoreAppointmentId = null,
}) => {
  if (!date) return [];
  const activeBarbersCount = Math.max(
    1,
    barbers.filter((b) => b.active !== false).length
  );

  const dayApts = appointments.filter(
    (a) =>
      a.date === date &&
      a.status !== 'cancelled' &&
      a.status !== 'no_show' &&
      (!ignoreAppointmentId || a.id !== ignoreAppointmentId)
  );

  const slotsInDay = Array.from(
    new Set(dayApts.map((a) => a.time?.slice(0, 5)).filter(Boolean))
  );

  return slotsInDay.filter((slot) => {
    const slotApts = dayApts.filter((a) => a.time?.slice(0, 5) === slot);
    if (selectedBarberId) {
      return slotApts.some((a) => a.barber_id === selectedBarberId);
    }
    return slotApts.length >= activeBarbersCount;
  });
};

/* ============================================================================
   QUADRO SEMANAL DE DIAS E TURNOS DE TRABALHO DOS BARBEIROS
   ============================================================================ */
const BARBER_SHIFT_PRESETS = {
  integral: {
    id: 'integral',
    label: 'Integral',
    badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    start: '09:00',
    end: '19:30',
    break_start: '12:00',
    break_end: '13:30',
  },
  manha: {
    id: 'manha',
    label: 'Manhã',
    badgeClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    start: '08:00',
    end: '13:00',
    break_start: '',
    break_end: '',
  },
  tarde: {
    id: 'tarde',
    label: 'Tarde',
    badgeClass: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
    start: '13:00',
    end: '19:30',
    break_start: '',
    break_end: '',
  },
  noite: {
    id: 'noite',
    label: 'Noite',
    badgeClass: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
    start: '17:00',
    end: '22:00',
    break_start: '',
    break_end: '',
  },
  custom: {
    id: 'custom',
    label: 'Personalizado',
    badgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    start: '09:00',
    end: '18:00',
    break_start: '',
    break_end: '',
  },
};

const buildDefaultBarberSchedule = (shop = null) => {
  const shopDays = Array.isArray(shop?.working_days)
    ? shop.working_days
    : [1, 2, 3, 4, 5, 6];
  const open = shop?.open_time || '09:00';
  const close = shop?.close_time || '19:30';
  const bStart = shop?.lunch_start || '12:00';
  const bEnd = shop?.lunch_end || '13:30';

  const schedule = {};
  WEEK_DAYS_OPTIONS.forEach((d) => {
    const enabled = shopDays.includes(d.id);
    schedule[String(d.id)] = {
      enabled,
      shift: enabled ? 'integral' : 'folga',
      start: open,
      end: d.id === 6 && !shop?.close_time ? '18:00' : close,
      break_start: bStart,
      break_end: bEnd,
    };
  });
  return schedule;
};

const normalizeBarberSchedule = (rawSchedule, shop = null) => {
  const fallback = buildDefaultBarberSchedule(shop);
  if (!rawSchedule || typeof rawSchedule !== 'object') return fallback;

  const normalized = {};
  WEEK_DAYS_OPTIONS.forEach((d) => {
    const key = String(d.id);
    const entry = rawSchedule[key] ?? rawSchedule[d.id];
    if (!entry || typeof entry !== 'object') {
      normalized[key] = fallback[key];
    } else {
      const enabled = entry.enabled !== false;
      normalized[key] = {
        enabled,
        shift: enabled
          ? BARBER_SHIFT_PRESETS[entry.shift]
            ? entry.shift
            : 'custom'
          : 'folga',
        start: entry.start || fallback[key].start,
        end: entry.end || fallback[key].end,
        break_start: entry.break_start ?? '',
        break_end: entry.break_end ?? '',
      };
    }
  });
  return normalized;
};

const isBarberWorkingAtSlot = (barber, dateStr, slotStr, shop = null) => {
  if (!barber || barber.active === false) return false;
  if (!barber.work_schedule || typeof barber.work_schedule !== 'object') {
    return true;
  }

  let weekday = null;
  if (dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    if (y && m && d) weekday = new Date(y, m - 1, d).getDay();
  }
  if (weekday === null) return true;

  const schedule = normalizeBarberSchedule(barber.work_schedule, shop);
  const dayCfg = schedule[String(weekday)];
  if (!dayCfg || !dayCfg.enabled) return false;

  const slotMin = toMinutes(slotStr);
  const startMin = toMinutes(dayCfg.start);
  const endMin = toMinutes(dayCfg.end);
  if (slotMin === null || startMin === null || endMin === null) return true;
  if (slotMin < startMin || slotMin > endMin) return false;

  const bStartMin = toMinutes(dayCfg.break_start);
  const bEndMin = toMinutes(dayCfg.break_end);
  if (
    bStartMin !== null &&
    bEndMin !== null &&
    bEndMin > bStartMin &&
    slotMin >= bStartMin &&
    slotMin < bEndMin
  ) {
    return false;
  }

  return true;
};

function BarberScheduleEditor({ schedule, onChange, shop = null }) {
  const safeSchedule = normalizeBarberSchedule(schedule, shop);

  const updateDay = (dayId, patch) => {
    const key = String(dayId);
    onChange({
      ...safeSchedule,
      [key]: {
        ...safeSchedule[key],
        ...patch,
      },
    });
  };

  const handleShiftChange = (dayId, shiftId) => {
    if (shiftId === 'folga') {
      updateDay(dayId, { enabled: false, shift: 'folga' });
      return;
    }
    const preset = BARBER_SHIFT_PRESETS[shiftId];
    if (preset && shiftId !== 'custom') {
      updateDay(dayId, {
        enabled: true,
        shift: shiftId,
        start: preset.start,
        end: preset.end,
        break_start: preset.break_start,
        break_end: preset.break_end,
      });
    } else {
      updateDay(dayId, { enabled: true, shift: 'custom' });
    }
  };

  const copyMondayToWeekdays = () => {
    const mon = safeSchedule['1'];
    const next = { ...safeSchedule };
    [2, 3, 4, 5].forEach((d) => {
      next[String(d)] = { ...mon };
    });
    onChange(next);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-black uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
          <CalendarClock className="w-3.5 h-3.5 text-amber-400" />
          Quadro Semanal de Dias e Turnos
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={copyMondayToWeekdays}
            className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-amber-500/40 text-[11px] font-bold text-amber-400 transition"
          >
            Copiar Seg → Ter a Sex
          </button>
          <button
            type="button"
            onClick={() => onChange(buildDefaultBarberSchedule(shop))}
            className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-[11px] font-bold text-zinc-300 transition"
          >
            Padrão da Loja
          </button>
        </div>
      </div>

      <div className="space-y-2">
        {WEEK_DAYS_OPTIONS.map((day) => {
          const cfg = safeSchedule[String(day.id)];
          return (
            <div
              key={day.id}
              className={`p-3 rounded-2xl border transition ${
                cfg.enabled
                  ? 'bg-zinc-950/90 border-zinc-800'
                  : 'bg-zinc-950/40 border-zinc-900 opacity-75'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-[120px]">
                  <button
                    type="button"
                    onClick={() =>
                      updateDay(day.id, {
                        enabled: !cfg.enabled,
                        shift: !cfg.enabled ? 'integral' : 'folga',
                      })
                    }
                    className={`px-2.5 py-1 rounded-lg text-xs font-black transition ${
                      cfg.enabled
                        ? 'bg-amber-500 text-zinc-950'
                        : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {day.label}
                  </button>
                  <span
                    className={`text-xs font-bold ${
                      cfg.enabled ? 'text-emerald-400' : 'text-zinc-500'
                    }`}
                  >
                    {cfg.enabled ? 'Trabalha' : 'Folga'}
                  </span>
                </div>

                <select
                  value={cfg.enabled ? cfg.shift : 'folga'}
                  onChange={(e) => handleShiftChange(day.id, e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-bold text-white"
                >
                  <option value="integral">Turno Integral</option>
                  <option value="manha">Turno Manhã</option>
                  <option value="tarde">Turno Tarde</option>
                  <option value="noite">Turno Noite</option>
                  <option value="custom">Horário Personalizado</option>
                  <option value="folga">Folga</option>
                </select>
              </div>

              {cfg.enabled && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2.5 pt-2.5 border-t border-zinc-900 text-[11px]">
                  <div>
                    <label className="block text-zinc-500 mb-0.5">Entrada</label>
                    <input
                      type="time"
                      value={cfg.start}
                      onChange={(e) =>
                        updateDay(day.id, { start: e.target.value, shift: 'custom' })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-500 mb-0.5">Saída</label>
                    <input
                      type="time"
                      value={cfg.end}
                      onChange={(e) =>
                        updateDay(day.id, { end: e.target.value, shift: 'custom' })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-500 mb-0.5">Intervalo Início</label>
                    <input
                      type="time"
                      value={cfg.break_start || ''}
                      onChange={(e) =>
                        updateDay(day.id, { break_start: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-500 mb-0.5">Intervalo Fim</label>
                    <input
                      type="time"
                      value={cfg.break_end || ''}
                      onChange={(e) =>
                        updateDay(day.id, { break_end: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white"
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================================
   COMPONENTES REUTILIZÁVEIS: FORMA DE PAGAMENTO E PRODUTOS EXTRAS
   ============================================================================ */
const PAYMENT_METHODS = [
  { id: 'pix', label: 'Pix', icon: QrCode, desc: 'Transferência instantânea' },
  { id: 'credit_card', label: 'Cartão de Crédito', icon: CreditCard, desc: 'Crédito na maquininha' },
  { id: 'cash', label: 'Dinheiro', icon: Banknote, desc: 'Pagamento em espécie' },
];

const EXTRA_PAYMENT_METHODS = {
  debit_card: { id: 'debit_card', label: 'Cartão de Débito', icon: CreditCard, desc: 'Débito na maquininha' },
};

const getPaymentMethodInfo = (methodId) =>
  PAYMENT_METHODS.find((m) => m.id === methodId) ||
  EXTRA_PAYMENT_METHODS[methodId] ||
  PAYMENT_METHODS[0];

/* ============================================================================
   HELPERS DE FUSO HORÁRIO LOCAL (BUG DAS 21H UTC) E CÁLCULO SERVIÇO X PRODUTO
   ============================================================================ */
const getLocalDateString = (dateObj = new Date()) => {
  const dt = dateObj instanceof Date ? dateObj : new Date(dateObj);
  if (Number.isNaN(dt.getTime())) {
    const fallback = new Date();
    const fy = fallback.getFullYear();
    const fm = String(fallback.getMonth() + 1).padStart(2, '0');
    const fd = String(fallback.getDate()).padStart(2, '0');
    return `${fy}-${fm}-${fd}`;
  }
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getLocalTodayStr = (dateObj = new Date()) => getLocalDateString(dateObj);

const getLocalCurrentMonth = (dateObj = new Date()) => {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
};

const parseSafeMoney = (val, fallback = 0) => {
  if (typeof val === 'number') return Number.isFinite(val) ? val : fallback;
  const str = String(val ?? '').trim().replace(/\s+/g, '');
  if (!str) return fallback;
  const normalized = str.includes(',')
    ? str.replace(/\./g, '').replace(',', '.')
    : str;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const getAppointmentProductsTotal = (apt) => {
  const items = Array.isArray(apt?.selected_products) ? apt.selected_products : [];
  return items.reduce((sum, item) => {
    const qty = Math.max(0, parseSafeMoney(item?.quantity, 0));
    const unit = parseSafeMoney(item?.unit_price ?? item?.price, 0);
    const lineTotal =
      item?.subtotal !== undefined && item?.subtotal !== null
        ? parseSafeMoney(item.subtotal, 0)
        : unit * qty;
    return sum + (Number.isFinite(lineTotal) ? lineTotal : 0);
  }, 0);
};

const getAppointmentServiceAmount = (apt) => {
  const snapshot = parseSafeMoney(apt?.price_snapshot, 0);
  const prodTotal = getAppointmentProductsTotal(apt);
  return Math.max(0, snapshot - prodTotal);
};

function PaymentMethodSelector({ value, onChange }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
      {PAYMENT_METHODS.map((pm) => {
        const Icon = pm.icon;
        const selected = value === pm.id;
        return (
          <button
            key={pm.id}
            type="button"
            onClick={() => onChange(pm.id)}
            className={`p-3.5 rounded-2xl border text-left transition flex items-center gap-3 ${
              selected
                ? 'bg-amber-500/15 border-amber-500 text-white shadow-lg shadow-amber-500/10'
                : 'bg-zinc-950/90 border-zinc-800 text-zinc-300 hover:border-zinc-700'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                selected
                  ? 'bg-amber-500 text-zinc-950'
                  : 'bg-zinc-900 text-amber-400 border border-zinc-800'
              }`}
            >
              <Icon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="font-bold text-xs text-white truncate">{pm.label}</p>
              <p className="text-[11px] text-zinc-400 leading-tight mt-0.5 truncate">{pm.desc}</p>
            </div>
          </button>
        );
      })}
    </div>
  );
}

function PaymentMethodBadge({ method }) {
  const found = getPaymentMethodInfo(method);
  const Icon = found.icon;
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-bold text-zinc-200">
      <Icon className="w-3.5 h-3.5 text-amber-400 shrink-0" />
      <span>{found.label}</span>
    </span>
  );
}


/* ============================================================================
   FLAGS DE MÓDULOS POR BARBEARIA (CONTROLE DO SUPER ADMIN)
   ============================================================================ */
const TENANT_MODULES = [
  {
    key: 'servicos',
    label: 'Serviços',
    shortLabel: 'Serviços',
    desc: 'Catálogo de serviços, preços e duração',
  },
  {
    key: 'barbeiros',
    label: 'Barbeiros',
    shortLabel: 'Barbeiros',
    desc: 'Equipe, comissões e login próprio de barbeiros',
  },
  {
    key: 'fluxo_caixa',
    label: 'Fluxo de Caixa',
    shortLabel: 'Caixa',
    desc: 'Abertura/fechamento de turno por barbeiro e PDV',
  },
  {
    key: 'financeiro',
    label: 'Financeiro Mensal',
    shortLabel: 'Financeiro',
    desc: 'DRE mensal, despesas, comissões e PDF mensal',
  },
  {
    key: 'estoque',
    label: 'Estoque',
    shortLabel: 'Estoque',
    desc: 'Produtos físicos, baixa de estoque e venda balcão',
  },
];

const DEFAULT_ENABLED_MODULES = {
  servicos: true,
  barbeiros: true,
  fluxo_caixa: true,
  financeiro: true,
  estoque: true,
};

const normalizeEnabledModules = (raw) => {
  const base = { ...DEFAULT_ENABLED_MODULES };
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    TENANT_MODULES.forEach((m) => {
      if (typeof raw[m.key] === 'boolean') {
        base[m.key] = raw[m.key];
      }
    });
  }
  return base;
};

const isModuleEnabled = (tenant, moduleKey) => {
  if (!tenant) return true;
  if (!tenant.enabled_modules || typeof tenant.enabled_modules !== 'object') return true;
  return tenant.enabled_modules[moduleKey] !== false;
};

const CASH_SHIFT_OPTIONS = [
  { id: 'manha', label: 'Manhã' },
  { id: 'tarde', label: 'Tarde' },
  { id: 'noite', label: 'Noite' },
  { id: 'integral', label: 'Integral' },
];

const getCashShiftLabel = (shiftId) =>
  CASH_SHIFT_OPTIONS.find((s) => s.id === shiftId)?.label || 'Integral';

const CASH_PAYMENT_OPTIONS = [
  { id: 'pix', label: 'Pix' },
  { id: 'credit_card', label: 'Cartão Crédito' },
  { id: 'debit_card', label: 'Cartão Débito' },
  { id: 'cash', label: 'Dinheiro' },
];

const getCashPaymentLabel = (methodId) =>
  CASH_PAYMENT_OPTIONS.find((p) => p.id === methodId)?.label || 'Pix';

function TenantModuleFlagsSelector({ value, onChange }) {
  const flags = normalizeEnabledModules(value);
  const toggleFlag = (key) => {
    onChange({ ...flags, [key]: !flags[key] });
  };
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-bold text-zinc-400 uppercase">
          Módulos Ativos desta Barbearia
        </label>
        <span className="text-[10px] font-bold text-amber-400">
          {TENANT_MODULES.filter((m) => flags[m.key]).length}/{TENANT_MODULES.length} ativos
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {TENANT_MODULES.map((mod) => {
          const enabled = flags[mod.key];
          return (
            <button
              key={mod.key}
              type="button"
              onClick={() => toggleFlag(mod.key)}
              className={`p-3 rounded-xl border text-left transition flex items-start justify-between gap-2 ${
                enabled
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-white'
                  : 'bg-zinc-950/80 border-zinc-800 text-zinc-500 hover:border-zinc-700'
              }`}
            >
              <div className="min-w-0">
                <p className={`text-xs font-black ${enabled ? 'text-white' : 'text-zinc-400'}`}>
                  {mod.label}
                </p>
                <p className="text-[10px] text-zinc-500 leading-snug mt-0.5">{mod.desc}</p>
              </div>
              <span
                className={`mt-0.5 shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black ${
                  enabled
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-zinc-800 text-zinc-500'
                }`}
              >
                {enabled ? 'ON' : 'OFF'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ProductSelectorBlock({ products = [], selectedProducts = {}, onChangeQty }) {
  const availableProducts = products.filter(
    (p) => p.active !== false && Number(p.stock_qty) > 0
  );

  if (availableProducts.length === 0) {
    return (
      <p className="text-xs text-zinc-500 bg-zinc-950/70 border border-zinc-800/80 rounded-2xl p-3.5">
        Nenhum produto extra disponível em estoque no momento.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      {availableProducts.map((prod) => {
        const qty = Number(selectedProducts[prod.id] || 0);
        const isSelected = qty > 0;
        const maxStock = Number(prod.stock_qty || 0);

        return (
          <div
            key={prod.id}
            className={`p-3.5 rounded-2xl border transition flex items-center justify-between gap-3 ${
              isSelected
                ? 'bg-amber-500/10 border-amber-500/60'
                : 'bg-zinc-950/90 border-zinc-800/90'
            }`}
          >
            <div className="min-w-0">
              <p className="font-bold text-xs text-white truncate">{prod.name}</p>
              <div className="flex items-center gap-2 mt-1">
                <span className="text-xs font-black text-amber-400">
                  R$ {Number(prod.sale_price).toFixed(2)}
                </span>
                <span className="text-[10px] text-zinc-500">({maxStock} disp.)</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 bg-zinc-900 border border-zinc-800 rounded-xl px-2 py-1 shrink-0">
              <button
                type="button"
                disabled={qty <= 0}
                onClick={() => onChangeQty(prod.id, Math.max(0, qty - 1))}
                className="p-1 text-zinc-400 hover:text-white disabled:opacity-30 transition"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-black text-white min-w-[18px] text-center">
                {qty}
              </span>
              <button
                type="button"
                disabled={qty >= maxStock}
                onClick={() => onChangeQty(prod.id, Math.min(maxStock, qty + 1))}
                className="p-1 text-zinc-400 hover:text-amber-400 disabled:opacity-30 transition"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

const normalizePhoneForMatch = (rawPhone) => {
  const digits = String(rawPhone || '').trim().replace(/\D/g, '').replace(/^0+/, '');
  if (!digits) return '';
  return digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits;
};

const formatWhatsAppNumber = (rawPhone) => {
  const digits = String(rawPhone || '').trim().replace(/\D/g, '').replace(/^0+/, '');
  if (!digits) return '';
  return digits.startsWith('55') && digits.length >= 12 ? digits : `55${digits}`;
};

const openWhatsAppMessage = (rawPhone, text) => {
  const waNumber = formatWhatsAppNumber(rawPhone);
  if (!waNumber) return;
  const url = `https://wa.me/${waNumber}?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
};

const getHoursUntilAppointment = (dateStr, timeStr) => {
  if (!dateStr || !timeStr) return 0;
  const cleanTime = timeStr.slice(0, 5);
  const aptDate = new Date(`${dateStr}T${cleanTime}:00`);
  if (Number.isNaN(aptDate.getTime())) return 0;
  const now = new Date();
  return (aptDate.getTime() - now.getTime()) / (1000 * 60 * 60);
};

const safeDecodeSlug = (pathname) => {
  if (!pathname || !pathname.startsWith('/b/')) return null;
  const raw = pathname.replace('/b/', '').replace(/\/$/, '');
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch (err) {
    console.warn('Slug inválido na URL:', raw, err);
    return raw;
  }
};

export default function App() {
  const [loadingApp, setLoadingApp] = useState(true);
  const [authUser, setAuthUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [impersonatedTenantId, setImpersonatedTenantId] = useState(null);

  const [publicSlug, setPublicSlug] = useState(() => safeDecodeSlug(window.location.pathname));

  const [tenants, setTenants] = useState([]);
  const [services, setServices] = useState([]);
  const [barbers, setBarbers] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [clients, setClients] = useState([]);
  const [products, setProducts] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [productSales, setProductSales] = useState([]);
  const [cashSessions, setCashSessions] = useState([]);
  const [cashMovements, setCashMovements] = useState([]);

  const [showLoginModal, setShowLoginModal] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const notify = (msg) => {
    setToast(msg);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3500);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const copyBookingLink = (slug) => {
    const url = `${window.location.origin}/b/${slug}`;
    navigator.clipboard.writeText(url);
    notify(`Link exclusivo copiado: ${url}`);
  };

  const loadPlatformData = async (currentUser = null) => {
    if (currentUser) {
      setLoadingProfile(true);
    }
    try {
      const [
        { data: tenantsData },
        { data: servicesData },
        { data: barbersData },
        { data: aptData },
        { data: productsData },
      ] = await Promise.all([
        supabase.from('tenants').select('*').order('created_at', { ascending: false }),
        supabase.from('services').select('*').eq('active', true).order('name', { ascending: true }),
        supabase.from('barbers').select('*').order('name', { ascending: true }),
        supabase.from('appointments').select('*').order('date', { ascending: false }),
        supabase.from('products').select('*').eq('active', true).order('name', { ascending: true }),
      ]);

      setTenants(tenantsData || []);
      setServices(servicesData || []);
      setBarbers(barbersData || []);
      setAppointments(aptData || []);
      setProducts(productsData || []);

      // Isolamento público: evita consultar tabelas administrativas sem usuário autenticado
      if (!currentUser) {
        setClients([]);
        setExpenses([]);
        setProductSales([]);
        setCashSessions([]);
        setCashMovements([]);
        setProfile(null);
        return;
      }

      const [
        { data: clientsData },
        { data: expensesData },
        { data: salesData },
        cashSessionsRes,
        cashMovementsRes,
        profileRes,
      ] = await Promise.all([
        supabase.from('clients').select('*').order('last_visit', { ascending: false }),
        supabase.from('expenses').select('*').order('date', { ascending: false }),
        supabase.from('product_sales').select('*').order('sold_at', { ascending: false }),
        supabase.from('cash_sessions').select('*').order('opened_at', { ascending: false }),
        supabase.from('cash_movements').select('*').order('created_at', { ascending: false }),
        supabase.from('profiles').select('*').eq('id', currentUser.id).maybeSingle(),
      ]);

      setClients(clientsData || []);
      setExpenses(expensesData || []);
      setProductSales(salesData || []);
      if (cashSessionsRes?.error) {
        console.error('Erro ao carregar cash_sessions:', cashSessionsRes.error);
      }
      if (cashMovementsRes?.error) {
        console.error('Erro ao carregar cash_movements:', cashMovementsRes.error);
      }
      if (profileRes?.error) {
        console.error('Erro ao carregar profile:', profileRes.error);
      }
      setCashSessions(cashSessionsRes?.error ? [] : (cashSessionsRes?.data || []));
      setCashMovements(cashMovementsRes?.error ? [] : (cashMovementsRes?.data || []));
      setProfile(profileRes?.data || null);
    } catch (err) {
      console.error('Erro ao carregar dados da plataforma:', err);
      notify('Erro ao sincronizar dados. Verifique sua conexão e tente novamente.');
    } finally {
      setLoadingApp(false);
      setLoadingProfile(false);
    }
  };

  useEffect(() => {
    let isMounted = true;

    const handlePopState = () => {
      setPublicSlug(safeDecodeSlug(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);

    // Listener único de autenticação (evita duplo carregamento inicial getSession + onAuthStateChange)
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!isMounted) return;
      const u = session?.user ?? null;
      setLoadingProfile(Boolean(u));
      setAuthUser(u);
      loadPlatformData(u);
    });

    return () => {
      isMounted = false;
      window.removeEventListener('popstate', handlePopState);
      listener?.subscription?.unsubscribe();
    };
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      setShowLoginModal(false);
      setEmail('');
      setPassword('');
      if (publicSlug) {
        window.history.pushState({}, '', '/');
        setPublicSlug(null);
      }
      notify('Acesso realizado com sucesso!');
    } catch (err) {
      setAuthError(err.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setLoadingProfile(false);
    setImpersonatedTenantId(null);
    setProfile(null);
    notify('Sessão encerrada.');
  };

  if (loadingApp) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-200 flex flex-col items-center justify-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center">
          <Loader2 className="w-6 h-6 text-amber-400 animate-spin" />
        </div>
        <span className="text-xs font-bold uppercase tracking-widest text-zinc-400">Carregando sistema...</span>
      </div>
    );
  }

  if (publicSlug) {
    const shop = tenants.find((t) => t.slug === publicSlug && t.status !== 'blocked');
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans relative overflow-x-hidden">
        <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-amber-500/10 via-zinc-950 to-zinc-950" />
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-zinc-900/95 backdrop-blur border border-amber-500/40 shadow-2xl text-sm font-medium text-white">
            <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{toast}</span>
          </div>
        )}
        <div className="relative z-10">
          <DedicatedShopBookingPage
            shop={shop}
            services={shop ? services.filter((s) => s.tenant_id === shop.id) : []}
            barbers={
              shop && isModuleEnabled(shop, 'barbeiros')
                ? barbers.filter((b) => b.tenant_id === shop.id && b.active !== false)
                : []
            }
            products={
              shop && isModuleEnabled(shop, 'estoque')
                ? products.filter((p) => p.tenant_id === shop.id)
                : []
            }
            allShopAppointments={shop ? appointments.filter((a) => a.tenant_id === shop.id) : []}
            onAppointmentChanged={() => loadPlatformData(authUser)}
            notify={notify}
          />
        </div>
      </div>
    );
  }

  const activeTenantId = impersonatedTenantId || profile?.tenant_id;
  const activeTenant = tenants.find((t) => t.id === activeTenantId);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans relative overflow-x-hidden">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-amber-500/5 via-zinc-950 to-zinc-950" />

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-zinc-900/95 backdrop-blur border border-amber-500/40 shadow-2xl text-sm font-medium text-white">
          <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}


      {impersonatedTenantId && (
        <div className="bg-gradient-to-r from-amber-500 to-amber-400 text-zinc-950 px-4 py-2.5 text-xs font-extrabold flex items-center justify-between sticky top-0 z-50 shadow-lg">
          <span className="flex items-center gap-2">
            <Shield className="w-4 h-4" />
            MODO SUPER ADMIN — Gerenciando: {activeTenant?.name}
          </span>
          <button
            onClick={() => setImpersonatedTenantId(null)}
            className="px-3 py-1 rounded-lg bg-zinc-950 text-amber-400 flex items-center gap-1 hover:bg-zinc-900 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Console Master
          </button>
        </div>
      )}

      <div className="relative z-10">
        {!authUser && (
          <PlatformHomePortal onOpenLogin={() => { setAuthError(''); setShowLoginModal(true); }} />
        )}

        {authUser && profile?.role === 'super_admin' && !impersonatedTenantId && (
          <SuperAdminConsole
            tenants={tenants}
            onRefresh={() => loadPlatformData(authUser)}
            onImpersonate={(id) => setImpersonatedTenantId(id)}
            onCopyLink={copyBookingLink}
            onLogout={handleLogout}
            notify={notify}
          />
        )}

        {authUser && (profile?.role === 'owner' || profile?.role === 'barber' || impersonatedTenantId) && (
          activeTenant ? (
            <OwnerDashboardShell
              key={activeTenantId}
              authUser={authUser}
              profile={profile}
              tenant={activeTenant}
              services={services.filter((s) => s.tenant_id === activeTenantId)}
              barbers={barbers.filter((b) => b.tenant_id === activeTenantId)}
              appointments={appointments.filter((a) => a.tenant_id === activeTenantId)}
              clients={clients.filter((c) => c.tenant_id === activeTenantId)}
              products={products.filter((p) => p.tenant_id === activeTenantId)}
              expenses={expenses.filter((e) => e.tenant_id === activeTenantId)}
              productSales={productSales.filter((s) => s.tenant_id === activeTenantId)}
              cashSessions={cashSessions.filter((cs) => cs.tenant_id === activeTenantId)}
              cashMovements={cashMovements.filter((cm) => cm.tenant_id === activeTenantId)}
              onCopyLink={() => copyBookingLink(activeTenant.slug)}
              onRefresh={() => loadPlatformData(authUser)}
              onLogout={handleLogout}
              notify={notify}
            />
          ) : (
            <div className="min-h-screen flex flex-col items-center justify-center p-4 text-center">
              <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-3xl p-6 space-y-4 shadow-2xl">
                <Store className="w-8 h-8 text-amber-400 mx-auto" />
                <h2 className="text-base font-bold text-white">Barbearia não encontrada ou inativa</h2>
                <p className="text-xs text-zinc-400">
                  Não foi possível carregar os dados da unidade vinculada a este perfil no momento.
                </p>
                <div className="flex items-center justify-center gap-2 pt-2">
                  <button
                    onClick={() => loadPlatformData(authUser)}
                    className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs transition"
                  >
                    Tentar novamente
                  </button>
                  {impersonatedTenantId ? (
                    <button
                      onClick={() => setImpersonatedTenantId(null)}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs transition"
                    >
                      Voltar ao Console
                    </button>
                  ) : (
                    <button
                      onClick={handleLogout}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs transition"
                    >
                      Sair
                    </button>
                  )}
                </div>
              </div>
            </div>
          )
        )}

      {authUser && loadingProfile && !profile && (
        <div className="relative z-10 min-h-screen flex flex-col items-center justify-center gap-3 text-zinc-300">
          <Loader2 className="w-6 h-6 text-amber-400 animate-spin" />
          <span className="text-xs font-bold uppercase tracking-widest text-zinc-400">
            Validando permissões de acesso...
          </span>
        </div>
      )}

        {authUser && !loadingProfile && !profile && !impersonatedTenantId && (
          <div className="min-h-screen flex flex-col items-center justify-center p-4 text-center">
            <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-3xl p-6 space-y-4 shadow-2xl">
              <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto" />
              <h2 className="text-base font-bold text-white">Perfil de acesso não encontrado</h2>
              <p className="text-xs text-zinc-400">
                Sua sessão está ativa, mas não foi possível localizar as permissões da sua conta.
              </p>
              <div className="flex items-center justify-center gap-2 pt-2">
                <button
                  onClick={() => loadPlatformData(authUser)}
                  className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs transition"
                >
                  Recarregar
                </button>
                <button
                  onClick={handleLogout}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs transition"
                >
                  Sair e tentar novamente
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {showLoginModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm overflow-y-auto flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-3xl p-7 shadow-2xl my-8">
            <div className="flex items-center justify-between mb-6">
              <BrandLogo subtitle="Acesso Restrito • Parceiros e Admin" />
              <button
                onClick={() => setShowLoginModal(false)}
                className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 transition"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-zinc-400 uppercase tracking-wider mb-1.5">
                  E-mail de Acesso
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seuemail@dominio.com"
                  className="w-full px-4 py-3 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-amber-500 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-400 uppercase tracking-wider mb-1.5">
                  Senha
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-4 py-3 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-amber-500 transition"
                />
              </div>

              {authError && (
                <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 p-3 rounded-xl">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-50 text-zinc-950 font-black text-sm transition flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20"
              >
                {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Entrar no Painel</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   1. PÁGINA EXCLUSIVA DA BARBEARIA (/b/slug) — AGENDAR + MEUS HORÁRIOS/CANCELAR
   ============================================================================ */
function DedicatedShopBookingPage({
  shop,
  services,
  barbers,
  products = [],
  allShopAppointments,
  onAppointmentChanged,
  notify,
}) {
  const todayStr = getLocalDateString();
  const [publicMode, setPublicMode] = useState('book'); // 'book' | 'manage'

  // Estados de Novo Agendamento
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [selectedBarberId, setSelectedBarberId] = useState('');
  const [date, setDate] = useState(todayStr);
  const [time, setTime] = useState('');
  const [selectedProducts, setSelectedProducts] = useState({});
  const [paymentMethod, setPaymentMethod] = useState('pix');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bookingConfirmed, setBookingConfirmed] = useState(null);

  // Estados de Consulta / Reagendamento / Cancelamento pelo Cliente
  const [lookupPhone, setLookupPhone] = useState('');
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [newRescheduleDate, setNewRescheduleDate] = useState(todayStr);
  const [newRescheduleTime, setNewRescheduleTime] = useState('');
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('Imprevisto de horário');
  const [processingClientAction, setProcessingClientAction] = useState(false);

  if (!shop) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-amber-400 mb-4 shadow-xl">
          <Store className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-black text-white">Barbearia não encontrada</h1>
        <p className="text-sm text-zinc-400 max-w-md mt-2">
          O link acessado não corresponde a nenhuma unidade ativa. Solicite o link oficial diretamente à barbearia.
        </p>
      </div>
    );
  }

  const minCancelHours = Number(shop.min_cancel_hours ?? 2);
  const activeAppointments = allShopAppointments.filter(
    (a) => a.status !== 'cancelled' && a.status !== 'no_show'
  );

  const selectedService = services.find((s) => s.id === selectedServiceId);
  const selectedBarber = barbers.find((b) => b.id === selectedBarberId);
  const activeDaySlots = getShopSlotsForDate(shop, date);
  const rescheduleDaySlots = getShopSlotsForDate(shop, newRescheduleDate);

  const handleProductQtyChange = (productId, nextQty) => {
    setSelectedProducts((prev) => {
      const updated = { ...prev };
      if (nextQty <= 0) delete updated[productId];
      else updated[productId] = nextQty;
      return updated;
    });
  };

  const chosenProductsList = Object.entries(selectedProducts)
    .map(([prodId, qty]) => {
      const prod = products.find((p) => p.id === prodId);
      if (!prod || qty <= 0) return null;
      return {
        product_id: prod.id,
        name: prod.name,
        quantity: qty,
        unit_price: Number(prod.sale_price || 0),
        subtotal: Number(prod.sale_price || 0) * qty,
      };
    })
    .filter(Boolean);

  const servicesSubtotal = Number(selectedService?.price || 0);
  const productsSubtotal = chosenProductsList.reduce((acc, item) => acc + item.subtotal, 0);
  const finalTotal = servicesSubtotal + productsSubtotal;

  const activeBarbers = barbers.filter((b) => b.active !== false);
  const activeBarbersCount = Math.max(1, activeBarbers.length);

  const isSlotPastToday = (targetDate, slotStr) => {
    if (targetDate !== todayStr) return false;
    const [h, m] = String(slotStr || '00:00').split(':').map(Number);
    const now = new Date();
    return h * 60 + m <= now.getHours() * 60 + now.getMinutes();
  };

  const isPublicSlotBooked = (slotStr) => {
    if (isSlotPastToday(date, slotStr)) return true;

    const slotApts = activeAppointments.filter(
      (a) => a.date === date && a.time?.slice(0, 5) === slotStr
    );

    const enabledBarbers = Array.isArray(activeBarbers)
      ? activeBarbers
      : (barbers || []).filter((b) => b.active !== false);

    if (selectedBarberId) {
      const chosenBarber = enabledBarbers.find((b) => b.id === selectedBarberId);
      if (chosenBarber && !isBarberWorkingAtSlot(chosenBarber, date, slotStr, shop)) {
        return true;
      }
      return slotApts.some((a) => a.barber_id === selectedBarberId);
    }

    // "Sem preferência": verifica quantos barbeiros ativos estão em turno nesse dia/horário
    const workingBarbersAtSlot = enabledBarbers.filter((b) =>
      isBarberWorkingAtSlot(b, date, slotStr, shop)
    );
    const capacityAtSlot =
      enabledBarbers.length === 0 ? activeBarbersCount : workingBarbersAtSlot.length;

    if (capacityAtSlot <= 0) return true;
    return slotApts.length >= capacityAtSlot;
  };

  const handleBook = async (e) => {
    e.preventDefault();
    if (!selectedServiceId || !date || !time || !clientName || !clientPhone) return;
    setSubmitting(true);

    // Verificação em tempo real no banco contra reservas simultâneas no mesmo horário
    let conflictQuery = supabase
      .from('appointments')
      .select('id, barber_id')
      .eq('tenant_id', shop.id)
      .eq('date', date)
      .eq('time', time)
      .not('status', 'in', '("cancelled","no_show")');

    if (selectedBarberId) {
      conflictQuery = conflictQuery.eq('barber_id', selectedBarberId);
    }

    const { data: liveConflicts, error: conflictErr } = await conflictQuery;
    if (!conflictErr) {
      const maxAllowed = selectedBarberId ? 1 : activeBarbersCount;
      if ((liveConflicts || []).length >= maxAllowed) {
        setSubmitting(false);
        notify('Este horário acabou de ser reservado por outro cliente. Escolha outro horário.');
        onAppointmentChanged();
        return;
      }
    }

    const cleanName = clientName.trim();
    const cleanPhone = clientPhone.trim();
    const phoneDigits = normalizePhoneForMatch(cleanPhone);
    const paymentLabel = getPaymentMethodInfo(paymentMethod).label;

    const { error } = await supabase.from('appointments').insert({
      tenant_id: shop.id,
      service_id: selectedServiceId,
      barber_id: selectedBarberId || null,
      client_name: cleanName,
      client_phone: cleanPhone,
      date,
      time,
      price_snapshot: finalTotal,
      payment_method: paymentMethod,
      selected_products: chosenProductsList,
      status: 'scheduled',
    });

    if (error) {
      setSubmitting(false);
      notify('Erro ao agendar: ' + error.message);
      return;
    }

    if (chosenProductsList.length > 0) {
      for (const item of chosenProductsList) {
        const originalProd = products.find((p) => p.id === item.product_id);
        if (originalProd) {
          await supabase
            .from('products')
            .update({ stock_qty: Math.max(0, Number(originalProd.stock_qty) - item.quantity) })
            .eq('id', item.product_id);
        }
        await supabase.from('product_sales').insert({
          tenant_id: shop.id,
          product_id: item.product_id,
          product_name: item.name,
          quantity: item.quantity,
          unit_price: item.unit_price,
          total_amount: item.subtotal,
          sold_at: date,
        });
      }
    }

    if (phoneDigits) {
      const { data: existingClient } = await supabase
        .from('clients')
        .select('id, total_visits')
        .eq('tenant_id', shop.id)
        .eq('phone_clean', phoneDigits)
        .maybeSingle();

      if (existingClient) {
        await supabase
          .from('clients')
          .update({
            name: cleanName,
            phone: cleanPhone,
            total_visits: (existingClient.total_visits || 0) + 1,
            last_visit: date,
          })
          .eq('id', existingClient.id);
      } else {
        await supabase.from('clients').insert({
          tenant_id: shop.id,
          name: cleanName,
          phone: cleanPhone,
          phone_clean: phoneDigits,
          total_visits: 1,
          last_visit: date,
        });
      }
    }

    if (shop.whatsapp_webhook_url) {
      const productsSummaryText =
        chosenProductsList.length > 0
          ? `\n🛍️ *Produtos:* ${chosenProductsList.map((p) => `${p.quantity}x ${p.name}`).join(', ')}`
          : '';
      try {
        fetch(shop.whatsapp_webhook_url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            event: 'appointment.created',
            barbershop_name: shop.name,
            client_name: cleanName,
            client_phone: formatWhatsAppNumber(cleanPhone),
            service_name: selectedService?.name,
            barber_name: selectedBarber?.name || 'Equipe',
            date,
            time,
            payment_method: paymentMethod,
            products: chosenProductsList,
            price: finalTotal,
            message: `Olá ${cleanName}! Seu agendamento na *${shop.name}* está confirmado:\n✂️ *Serviço:* ${selectedService?.name}${productsSummaryText}\n💈 *Profissional:* ${selectedBarber?.name || 'Primeiro disponível'}\n📅 *Data:* ${date} às *${time}*\n💳 *Pagamento:* ${paymentLabel}\n💰 *Total:* R$ ${finalTotal.toFixed(2)}`,
          }),
        }).catch(() => {});
      } catch (_) {}
    }

    setSubmitting(false);
    setLookupPhone(cleanPhone);
    setBookingConfirmed({
      serviceName: selectedService?.name,
      barberName: selectedBarber?.name || 'Primeiro profissional disponível',
      servicesSubtotal,
      productsSubtotal,
      products: chosenProductsList,
      paymentMethod,
      price: finalTotal,
      date,
      time,
      clientName: cleanName,
      clientPhone: cleanPhone,
    });
    setClientName('');
    setClientPhone('');
    setTime('');
    setSelectedProducts({});
    setPaymentMethod('pix');
    onAppointmentChanged();
  };

  const handleSendReceiptToShopWhatsApp = () => {
    if (!bookingConfirmed || !shop.owner_phone) return;
    const paymentLabel = getPaymentMethodInfo(bookingConfirmed.paymentMethod).label;
    const productsLine =
      bookingConfirmed.products?.length > 0
        ? `\n🛍️ *Produtos:* ${bookingConfirmed.products.map((p) => `${p.quantity}x ${p.name}`).join(', ')}`
        : '';
    const msg = `Olá *${shop.name}*! Acabei de agendar pelo site:\n\n👤 *Cliente:* ${bookingConfirmed.clientName}\n✂️ *Serviço:* ${bookingConfirmed.serviceName}${productsLine}\n💈 *Profissional:* ${bookingConfirmed.barberName}\n📅 *Data:* ${bookingConfirmed.date} às *${bookingConfirmed.time}*\n💳 *Pagamento:* ${paymentLabel}\n💰 *Total:* R$ ${Number(bookingConfirmed.price).toFixed(2)}`;
    openWhatsAppMessage(shop.owner_phone, msg);
  };

  // Filtra agendamentos futuros do cliente pelo telefone digitado
  const lookupDigits = normalizePhoneForMatch(lookupPhone);
  const clientUpcomingAppointments =
    lookupDigits.length >= 8
      ? allShopAppointments.filter((a) => {
          const aptDigits = normalizePhoneForMatch(a.client_phone);
          return (
            a.status === 'scheduled' &&
            a.date >= todayStr &&
            aptDigits.endsWith(lookupDigits.slice(-8))
          );
        })
      : [];

  const handleConfirmClientCancel = async () => {
    if (!cancelTarget) return;
    setProcessingClientAction(true);

    const { error } = await supabase
      .from('appointments')
      .update({
        status: 'cancelled',
        cancellation_reason: `Cliente: ${cancelReason}`,
      })
      .eq('id', cancelTarget.id);

    if (error) {
      setProcessingClientAction(false);
      notify('Erro ao cancelar: ' + error.message);
      return;
    }

    // Estorna estoque e venda de produtos extras vinculados ao agendamento cancelado pelo cliente
    if (
      cancelTarget.status !== 'cancelled' &&
      cancelTarget.status !== 'no_show' &&
      Array.isArray(cancelTarget.selected_products) &&
      cancelTarget.selected_products.length > 0
    ) {
      for (const item of cancelTarget.selected_products) {
        const prodId = item.product_id || item.id;
        const qty = Math.max(0, Number(item.quantity || 0));
        if (!prodId || qty <= 0) continue;

        const { data: freshProd } = await supabase
          .from('products')
          .select('id, stock_qty')
          .eq('id', prodId)
          .maybeSingle();

        if (freshProd) {
          await supabase
            .from('products')
            .update({ stock_qty: Number(freshProd.stock_qty || 0) + qty })
            .eq('id', prodId);
        }

        const { data: matchingSale } = await supabase
          .from('product_sales')
          .select('id')
          .eq('tenant_id', shop.id)
          .eq('product_id', prodId)
          .eq('quantity', qty)
          .order('sold_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (matchingSale?.id) {
          await supabase.from('product_sales').delete().eq('id', matchingSale.id);
        }
      }
    }

    if (shop.whatsapp_webhook_url) {
      try {
        fetch(shop.whatsapp_webhook_url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            event: 'appointment.cancelled_by_client',
            barbershop_name: shop.name,
            client_name: cancelTarget.client_name,
            date: cancelTarget.date,
            time: cancelTarget.time,
            reason: cancelReason,
          }),
        }).catch(() => {});
      } catch (_) {}
    }

    setProcessingClientAction(false);
    setCancelTarget(null);
    notify('Horário cancelado e liberado na agenda!');
    onAppointmentChanged();
  };

  const handleConfirmClientReschedule = async () => {
    if (!rescheduleTarget || !newRescheduleDate || !newRescheduleTime) return;
    setProcessingClientAction(true);

    const { error } = await supabase
      .from('appointments')
      .update({
        date: newRescheduleDate,
        time: newRescheduleTime,
      })
      .eq('id', rescheduleTarget.id);

    setProcessingClientAction(false);

    if (error) {
      notify('Erro ao reagendar: ' + error.message);
      return;
    }

    setRescheduleTarget(null);
    setNewRescheduleTime('');
    notify(`Horário remarcado para ${newRescheduleDate} às ${newRescheduleTime}!`);
    onAppointmentChanged();
  };

  const isRescheduleSlotOccupied = (slotStr) => {
    if (!rescheduleTarget) return true;
    if (isSlotPastToday(newRescheduleDate, slotStr)) return true;
    const slotApts = activeAppointments.filter(
      (a) =>
        a.id !== rescheduleTarget.id &&
        a.date === newRescheduleDate &&
        a.time?.slice(0, 5) === slotStr
    );
    if (rescheduleTarget.barber_id) {
      return slotApts.some((a) => a.barber_id === rescheduleTarget.barber_id);
    }
    return slotApts.length >= activeBarbersCount;
  };

  const showBarbersStep = isModuleEnabled(shop, 'barbeiros');
  const showProductsStep = isModuleEnabled(shop, 'estoque');
  const visibleStepKeys = [
    'service',
    ...(showBarbersStep ? ['barber'] : []),
    'datetime',
    ...(showProductsStep ? ['products'] : []),
    'payment',
    'client',
  ];
  const getStepNumber = (stepKey) => {
    const idx = visibleStepKeys.indexOf(stepKey);
    return idx >= 0 ? idx + 1 : 1;
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 sm:py-10">
      <div className="bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-950 border border-zinc-800/90 rounded-3xl p-6 mb-5 shadow-2xl relative overflow-hidden">
        <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-amber-500/10 blur-2xl pointer-events-none" />
        <div className="flex flex-wrap items-center justify-between gap-4 relative z-10">
          <BrandLogo
            title={shop.name}
            badge="AGENDAMENTO"
            subtitle="Reserva Online • Confirmação Imediata"
            logoUrl={shop.logo_url}
          />
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            Agenda Aberta
          </span>
        </div>

        <div className="mt-5 pt-4 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-3 relative z-10">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPublicMode('book')}
              className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition ${
                publicMode === 'book'
                  ? 'bg-amber-500 text-zinc-950 shadow-lg shadow-amber-500/20'
                  : 'bg-zinc-950 border border-zinc-800 text-zinc-300 hover:text-white'
              }`}
            >
              <Scissors className="w-3.5 h-3.5" /> Novo Agendamento
            </button>
            <button
              type="button"
              onClick={() => setPublicMode('manage')}
              className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition ${
                publicMode === 'manage'
                  ? 'bg-amber-500 text-zinc-950 shadow-lg shadow-amber-500/20'
                  : 'bg-zinc-950 border border-zinc-800 text-zinc-300 hover:text-white'
              }`}
            >
              <CalendarClock className="w-3.5 h-3.5" /> Meus Horários / Cancelar
            </button>
          </div>

          {shop.owner_phone && (
            <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
              <Phone className="w-3.5 h-3.5 text-amber-400" /> {shop.owner_phone}
            </span>
          )}
        </div>
      </div>

      {/* MODO 1: NOVO AGENDAMENTO */}
      {publicMode === 'book' && (
        <>
          {bookingConfirmed ? (
            <div className="bg-zinc-900 border border-emerald-500/30 rounded-3xl p-7 text-center shadow-2xl">
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h2 className="text-2xl font-black text-white">Horário Confirmado!</h2>
              <p className="text-sm text-zinc-400 mt-1.5">
                Tudo certo, <strong className="text-white">{bookingConfirmed.clientName}</strong>. Te esperamos na{' '}
                <strong className="text-amber-400">{shop.name}</strong>.
              </p>

              <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-5 my-6 text-left text-xs space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-zinc-400">Serviço escolhido</span>
                  <span className="font-bold text-white text-sm">
                    {bookingConfirmed.serviceName} (R$ {Number(bookingConfirmed.servicesSubtotal).toFixed(2)})
                  </span>
                </div>

                {bookingConfirmed.products?.length > 0 && (
                  <div className="flex justify-between items-start gap-2">
                    <span className="text-zinc-400">Produtos extras</span>
                    <div className="text-right font-bold text-zinc-200">
                      {bookingConfirmed.products.map((p) => (
                        <div key={p.product_id}>
                          {p.quantity}x {p.name} (R$ {Number(p.subtotal).toFixed(2)})
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-between items-center">
                  <span className="text-zinc-400">Profissional</span>
                  <span className="font-bold text-white">{bookingConfirmed.barberName}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-zinc-400">Data e Horário</span>
                  <span className="font-bold text-amber-400">{bookingConfirmed.date} às {bookingConfirmed.time}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-zinc-400">Forma de pagamento</span>
                  <PaymentMethodBadge method={bookingConfirmed.paymentMethod} />
                </div>
                <div className="pt-2.5 border-t border-zinc-800/80 flex justify-between items-center">
                  <span className="text-zinc-400">Total no local</span>
                  <span className="font-black text-emerald-400 text-base">R$ {Number(bookingConfirmed.price).toFixed(2)}</span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                {shop.owner_phone && (
                  <button
                    onClick={handleSendReceiptToShopWhatsApp}
                    className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20"
                  >
                    <MessageCircle className="w-4 h-4" /> Enviar Comprovante no WhatsApp
                  </button>
                )}
                <button
                  onClick={() => { setBookingConfirmed(null); setPublicMode('manage'); }}
                  className="w-full sm:w-auto px-5 py-3.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs transition"
                >
                  Ver Meus Horários
                </button>
                <button
                  onClick={() => setBookingConfirmed(null)}
                  className="w-full sm:w-auto px-5 py-3.5 rounded-xl bg-zinc-950 border border-zinc-800 hover:border-zinc-700 text-white font-bold text-xs transition"
                >
                  Novo Agendamento
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleBook} className="space-y-6">
              {/* PASSO 1: SERVIÇO */}
              <div className="bg-zinc-900/80 backdrop-blur border border-zinc-800 rounded-3xl p-5 sm:p-6">
                <div className="flex items-center gap-2.5 mb-4">
                  <span className="w-6 h-6 rounded-lg bg-amber-500 text-zinc-950 font-black text-xs flex items-center justify-center">
                    {getStepNumber('service')}
                  </span>
                  <h2 className="font-black text-sm uppercase tracking-wider text-white">Escolha o Serviço</h2>
                </div>

                {services.length === 0 ? (
                  <p className="text-xs text-zinc-500">Nenhum serviço disponível no momento.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {services.map((s) => {
                      const selected = selectedServiceId === s.id;
                      return (
                        <button
                          type="button"
                          key={s.id}
                          onClick={() => setSelectedServiceId(s.id)}
                          className={`p-4 rounded-2xl border text-left transition-all relative ${
                            selected
                              ? 'bg-amber-500/15 border-amber-500 shadow-lg shadow-amber-500/10'
                              : 'bg-zinc-950/90 border-zinc-800/90 hover:border-zinc-700'
                          }`}
                        >
                          <div className="flex justify-between items-start gap-2">
                            <span className={`font-bold text-sm ${selected ? 'text-white' : 'text-zinc-200'}`}>
                              {s.name}
                            </span>
                            <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-400 text-xs font-black shrink-0">
                              R$ {Number(s.price).toFixed(2)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between mt-2.5 text-[11px] text-zinc-500">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" /> {s.duration} min
                            </span>
                            {selected && <span className="text-amber-400 font-bold">Selecionado ✓</span>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* PASSO 2: PROFISSIONAL */}
              {showBarbersStep && (
              <div className="bg-zinc-900/80 backdrop-blur border border-zinc-800 rounded-3xl p-5 sm:p-6">
                <div className="flex items-center gap-2.5 mb-4">
                  <span className="w-6 h-6 rounded-lg bg-amber-500 text-zinc-950 font-black text-xs flex items-center justify-center">
                    {getStepNumber('barber')}
                  </span>
                  <h2 className="font-black text-sm uppercase tracking-wider text-white">Escolha o Profissional</h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => { setSelectedBarberId(''); setTime(''); }}
                    className={`p-3.5 rounded-2xl border flex items-center gap-3 text-left transition ${
                      selectedBarberId === ''
                        ? 'bg-amber-500/15 border-amber-500 text-white'
                        : 'bg-zinc-950/90 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-xl bg-zinc-800 flex items-center justify-center text-amber-400 font-black text-xs shrink-0">
                      <Users className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-bold text-xs text-white">Sem preferência</p>
                      <p className="text-[11px] text-zinc-500">Primeiro barbeiro livre</p>
                    </div>
                  </button>

                  {barbers.map((b) => {
                    const selected = selectedBarberId === b.id;
                    const initials = b.name.split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase();
                    return (
                      <button
                        type="button"
                        key={b.id}
                        onClick={() => { setSelectedBarberId(b.id); setTime(''); }}
                        className={`p-3.5 rounded-2xl border flex items-center gap-3 text-left transition ${
                          selected
                            ? 'bg-amber-500/15 border-amber-500 text-white'
                            : 'bg-zinc-950/90 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-zinc-950 flex items-center justify-center font-black text-xs shrink-0">
                          {initials}
                        </div>
                        <div>
                          <p className="font-bold text-xs text-white">{b.name}</p>
                          <p className="text-[11px] text-zinc-400">{b.role_title}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              )}

              {/* PASSO 3: DATA E HORÁRIO */}
              <div className="bg-zinc-900/80 backdrop-blur border border-zinc-800 rounded-3xl p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-amber-500 text-zinc-950 font-black text-xs flex items-center justify-center">
                      {getStepNumber('datetime')}
                    </span>
                    <h2 className="font-black text-sm uppercase tracking-wider text-white">Data e Horário</h2>
                  </div>
                  <input
                    type="date"
                    required
                    min={todayStr}
                    value={date}
                    onChange={(e) => { setDate(e.target.value); setTime(''); }}
                    className="px-3.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-bold text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>

                {activeDaySlots.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-zinc-950/80 border border-zinc-800 text-center">
                    <p className="text-xs font-bold text-amber-400">
                      A barbearia não funciona neste dia da semana.
                    </p>
                    <p className="text-[11px] text-zinc-400 mt-1">
                      Selecione outra data no calendário acima para ver os horários livres.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                    {activeDaySlots.map((slot) => {
                      const isBooked = isPublicSlotBooked(slot);
                      const isSelected = time === slot;
                      return (
                        <button
                          type="button"
                          key={slot}
                          disabled={isBooked}
                          onClick={() => setTime(slot)}
                          className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                            isBooked
                              ? 'bg-zinc-950/40 border-zinc-900 text-zinc-600 line-through cursor-not-allowed'
                              : isSelected
                              ? 'bg-amber-500 border-amber-400 text-zinc-950 font-black shadow-md shadow-amber-500/20'
                              : 'bg-zinc-950 border-zinc-800 text-zinc-200 hover:border-amber-500/50'
                          }`}
                        >
                          {slot}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* PASSO 4: PRODUTOS EXTRAS (OPCIONAL) */}
              {showProductsStep && (
              <div className="bg-zinc-900/80 backdrop-blur border border-zinc-800 rounded-3xl p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-amber-500 text-zinc-950 font-black text-xs flex items-center justify-center">
                      {getStepNumber('products')}
                    </span>
                    <h2 className="font-black text-sm uppercase tracking-wider text-white">
                      Produtos Extras <span className="text-zinc-500 font-semibold normal-case">(Opcional)</span>
                    </h2>
                  </div>
                  {productsSubtotal > 0 && (
                    <span className="text-xs font-black text-amber-400">
                      + R$ {productsSubtotal.toFixed(2)}
                    </span>
                  )}
                </div>

                <ProductSelectorBlock
                  products={products}
                  selectedProducts={selectedProducts}
                  onChangeQty={handleProductQtyChange}
                />
              </div>

              )}

              {/* PASSO 5: FORMA DE PAGAMENTO */}
              <div className="bg-zinc-900/80 backdrop-blur border border-zinc-800 rounded-3xl p-5 sm:p-6">
                <div className="flex items-center gap-2.5 mb-4">
                  <span className="w-6 h-6 rounded-lg bg-amber-500 text-zinc-950 font-black text-xs flex items-center justify-center">
                    {getStepNumber('payment')}
                  </span>
                  <h2 className="font-black text-sm uppercase tracking-wider text-white">
                    Forma de Pagamento
                  </h2>
                </div>

                <PaymentMethodSelector value={paymentMethod} onChange={setPaymentMethod} />
              </div>

              {/* PASSO 6: SEUS DADOS E RESUMO FINAL */}
              <div className="bg-zinc-900/80 backdrop-blur border border-zinc-800 rounded-3xl p-5 sm:p-6">
                <div className="flex items-center gap-2.5 mb-4">
                  <span className="w-6 h-6 rounded-lg bg-amber-500 text-zinc-950 font-black text-xs flex items-center justify-center">
                    {getStepNumber('client')}
                  </span>
                  <h2 className="font-black text-sm uppercase tracking-wider text-white">Seus Dados (WhatsApp)</h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-zinc-400 mb-1">Seu Nome</label>
                    <input
                      type="text"
                      required
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="Como gostaria de ser chamado"
                      className="w-full px-3.5 py-3 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-zinc-400 mb-1">WhatsApp com DDD</label>
                    <input
                      type="text"
                      required
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      placeholder="(82) 99999-9999"
                      className="w-full px-3.5 py-3 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                </div>

                {selectedService && (
                  <div className="p-4 rounded-2xl bg-zinc-950 border border-zinc-800 mb-4 space-y-2.5 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="text-zinc-400">
                        Subtotal de Serviços ({selectedService.name}{time ? ` • ${date} às ${time}` : ''})
                      </span>
                      <span className="font-bold text-white">R$ {servicesSubtotal.toFixed(2)}</span>
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-zinc-400">
                        Subtotal de Produtos ({chosenProductsList.reduce((acc, item) => acc + item.quantity, 0)} un.)
                      </span>
                      <span className="font-bold text-white">R$ {productsSubtotal.toFixed(2)}</span>
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-zinc-400">Forma de pagamento</span>
                      <PaymentMethodBadge method={paymentMethod} />
                    </div>

                    <div className="pt-2.5 border-t border-zinc-800 flex justify-between items-center">
                      <span className="font-bold text-zinc-200">Total Final</span>
                      <span className="text-base font-black text-amber-400">
                        R$ {finalTotal.toFixed(2)}
                      </span>
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-zinc-400 mb-4 flex items-center gap-1.5 bg-zinc-950/70 p-2.5 rounded-xl border border-zinc-800/80">
                  <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>
                    Precisa remarcar ou cancelar? Você pode alterar pelo botão <strong>Meus Horários</strong> com até{' '}
                    <strong className="text-zinc-200">{minCancelHours}h de antecedência</strong>.
                  </span>
                </p>

                <button
                  type="submit"
                  disabled={submitting || !selectedServiceId || !time}
                  className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-40 text-zinc-950 font-black text-sm transition shadow-xl shadow-amber-500/20 flex items-center justify-center gap-2"
                >
                  <span>{submitting ? 'Confirmando reserva...' : 'Confirmar Agendamento'}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}
        </>
      )}

      {/* MODO 2: CONSULTAR, REAGENDAR OU CANCELAR PELO CLIENTE */}
      {publicMode === 'manage' && (
        <div className="bg-zinc-900/80 backdrop-blur border border-zinc-800 rounded-3xl p-6 space-y-5">
          <div>
            <h2 className="font-black text-base text-white flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-amber-400" /> Meus Agendamentos na {shop.name}
            </h2>
            <p className="text-xs text-zinc-400 mt-1">
              Informe o número de WhatsApp usado na reserva para visualizar, remarcar ou cancelar seu horário.
            </p>
          </div>

          <div className="relative">
            <Phone className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={lookupPhone}
              onChange={(e) => setLookupPhone(e.target.value)}
              placeholder="Digite seu WhatsApp com DDD (ex: 82 99999-9999)"
              className="w-full pl-10 pr-4 py-3 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:border-amber-500 focus:outline-none"
            />
          </div>

          {lookupDigits.length >= 8 && (
            <div className="space-y-3">
              {clientUpcomingAppointments.length === 0 ? (
                <div className="p-6 rounded-2xl bg-zinc-950 border border-dashed border-zinc-800 text-center">
                  <p className="text-xs text-zinc-400">
                    Nenhum agendamento futuro encontrado para este número.
                  </p>
                </div>
              ) : (
                clientUpcomingAppointments.map((apt) => {
                  const srv = services.find((s) => s.id === apt.service_id);
                  const brb = barbers.find((b) => b.id === apt.barber_id);
                  const hoursLeft = getHoursUntilAppointment(apt.date, apt.time);
                  const canSelfModify = minCancelHours === 0 || hoursLeft >= minCancelHours;

                  return (
                    <div
                      key={apt.id}
                      className="p-4 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-3"
                    >
                      <div className="flex flex-wrap justify-between items-start gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-md bg-amber-500/15 text-amber-400 text-xs font-black">
                              {apt.date} às {apt.time?.slice(0, 5)}
                            </span>
                            {apt.payment_method && <PaymentMethodBadge method={apt.payment_method} />}
                          </div>
                          <h3 className="font-bold text-sm text-white mt-2">
                            {srv?.name || 'Atendimento'} • R$ {Number(apt.price_snapshot).toFixed(2)}
                          </h3>
                          <p className="text-xs text-zinc-400">
                            Cliente: {apt.client_name} • Profissional: {brb?.name || 'Equipe'}
                          </p>
                        </div>
                      </div>

                      {canSelfModify ? (
                        <div className="flex flex-wrap gap-2 pt-2 border-t border-zinc-900">
                          <button
                            type="button"
                            onClick={() => {
                              setRescheduleTarget(apt);
                              setNewRescheduleDate(apt.date);
                              setNewRescheduleTime('');
                            }}
                            className="px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-400 hover:bg-amber-500/25 text-xs font-black flex items-center gap-1.5 transition"
                          >
                            <RefreshCw className="w-3.5 h-3.5" /> Trocar Horário
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCancelTarget(apt);
                              setCancelReason('Imprevisto de horário');
                            }}
                            className="px-3.5 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 hover:bg-rose-500/25 text-xs font-bold flex items-center gap-1.5 transition"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Cancelar Reserva
                          </button>
                        </div>
                      ) : (
                        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-300 flex flex-wrap items-center justify-between gap-2">
                          <span>
                            Faltam menos de {minCancelHours}h para o corte. Alterações em cima da hora são feitas pelo WhatsApp:
                          </span>
                          {shop.owner_phone && (
                            <button
                              type="button"
                              onClick={() =>
                                openWhatsAppMessage(
                                  shop.owner_phone,
                                  `Olá *${shop.name}*! Sou *${apt.client_name}* e preciso falar sobre meu horário de hoje às *${apt.time?.slice(0, 5)}*.`
                                )
                              }
                              className="px-3 py-1.5 rounded-lg bg-emerald-500 text-zinc-950 font-black text-[11px] inline-flex items-center gap-1"
                            >
                              <MessageCircle className="w-3 h-3" /> Falar com a Barbearia
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}

      {/* MODAL REAGENDAMENTO PELO CLIENTE */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm overflow-y-auto flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-3xl p-6 shadow-2xl my-8 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-base text-white">Trocar Data ou Horário</h3>
              <button onClick={() => setRescheduleTarget(null)} className="text-zinc-400 hover:text-white">
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-zinc-400 mb-1">Nova Data</label>
              <input
                type="date"
                min={todayStr}
                value={newRescheduleDate}
                onChange={(e) => { setNewRescheduleDate(e.target.value); setNewRescheduleTime(''); }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-bold text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-zinc-400 mb-1.5">Novo Horário Livre</label>
              {rescheduleDaySlots.length === 0 ? (
                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 text-center text-xs text-amber-400 font-bold">
                  A barbearia não funciona nesta data. Escolha outro dia acima.
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {rescheduleDaySlots.map((slot) => {
                    const occupied = isRescheduleSlotOccupied(slot);
                    const picked = newRescheduleTime === slot;
                    return (
                      <button
                        type="button"
                        key={slot}
                        disabled={occupied}
                        onClick={() => setNewRescheduleTime(slot)}
                        className={`py-2 rounded-xl text-xs font-bold border ${
                          occupied
                            ? 'bg-zinc-950/40 border-zinc-900 text-zinc-600 line-through'
                            : picked
                            ? 'bg-amber-500 border-amber-400 text-zinc-950 font-black'
                            : 'bg-zinc-950 border-zinc-800 text-zinc-200'
                        }`}
                      >
                        {slot}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={processingClientAction || !newRescheduleTime}
              onClick={handleConfirmClientReschedule}
              className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 font-black text-sm transition"
            >
              {processingClientAction ? 'Salvando...' : 'Confirmar Novo Horário'}
            </button>
          </div>
        </div>
      )}

      {/* MODAL CANCELAMENTO PELO CLIENTE */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm overflow-y-auto flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-3xl p-6 shadow-2xl my-8 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-base text-white">Cancelar Agendamento</h3>
              <button onClick={() => setCancelTarget(null)} className="text-zinc-400 hover:text-white">
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-zinc-400">
              Você está cancelando seu horário de <strong className="text-white">{cancelTarget.date} às {cancelTarget.time?.slice(0, 5)}</strong>. A vaga será liberada imediatamente na agenda.
            </p>

            <div>
              <label className="block text-[11px] font-bold uppercase text-zinc-400 mb-1">Motivo (opcional)</label>
              <select
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
              >
                <option value="Imprevisto de horário">Imprevisto de horário</option>
                <option value="Vou remarcar outro dia">Vou remarcar outro dia</option>
                <option value="Compromisso de trabalho">Compromisso de trabalho</option>
                <option value="Outro motivo">Outro motivo</option>
              </select>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="flex-1 py-3 rounded-xl bg-zinc-800 text-white font-bold text-xs"
              >
                Manter Horário
              </button>
              <button
                type="button"
                disabled={processingClientAction}
                onClick={handleConfirmClientCancel}
                className="flex-1 py-3 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-black text-xs"
              >
                {processingClientAction ? 'Cancelando...' : 'Confirmar Cancelamento'}
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="text-center text-[11px] text-zinc-600 mt-10">
        Sistema de agendamento exclusivo • Navalha.io
      </footer>
    </div>
  );
}

/* ============================================================================
   2. PORTAL INSTITUCIONAL COM DEMONSTRAÇÃO INTERATIVA E CONTATO COMERCIAL
   ============================================================================ */
function PlatformHomePortal({ onOpenLogin }) {
  const [demoStep, setDemoStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [quoteShopName, setQuoteShopName] = useState('');
  const [quoteBarbersCount, setQuoteBarbersCount] = useState('2 a 4 cadeiras');

  const demoSteps = [
    {
      stepNumber: '1',
      title: 'Cliente abre o link da bio',
      caption: 'Visualiza os serviços, valores e duração sem precisar baixar aplicativo.',
    },
    {
      stepNumber: '2',
      title: 'Escolhe o barbeiro favorito',
      caption: 'Seleciona o profissional ou o primeiro horário disponível na equipe.',
    },
    {
      stepNumber: '3',
      title: 'Marca o horário livre',
      caption: 'Horários já ocupados ficam bloqueados automaticamente para evitar choque.',
    },
    {
      stepNumber: '4',
      title: 'Confirmação e WhatsApp',
      caption: 'Reserva entra na agenda do dono e o cliente recebe comprovante na hora.',
    },
  ];

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => {
      setDemoStep((prev) => (prev + 1) % 4);
    }, 2600);
    return () => clearInterval(timer);
  }, [isPlaying]);

  const handleRequestQuote = (e) => {
    if (e) e.preventDefault();
    const shopInfo = quoteShopName.trim() ? ` para a *${quoteShopName.trim()}*` : '';
    const msg = `Olá! Vi a demonstração do sistema *Navalha.io* e gostaria de solicitar um orçamento${shopInfo} (${quoteBarbersCount}).`;
    openWhatsAppMessage(COMMERCIAL_WHATSAPP, msg);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 min-h-screen flex flex-col justify-between">
      <header className="flex flex-wrap items-center justify-between gap-3 py-3 px-4 rounded-2xl bg-zinc-900/70 backdrop-blur border border-zinc-800">
        <BrandLogo />
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => handleRequestQuote()}
            className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 hover:bg-emerald-500/25 text-emerald-400 text-xs font-black transition"
          >
            <MessageCircle className="w-3.5 h-3.5" /> Solicitar Orçamento
          </button>
          <button
            onClick={onOpenLogin}
            className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs sm:text-sm font-black flex items-center gap-2 transition shadow-lg shadow-amber-500/20"
          >
            <Shield className="w-4 h-4" /> Entrar no Painel
          </button>
        </div>
      </header>

      <main className="my-10 sm:my-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 text-left">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-bold mb-5">
              <Sparkles className="w-3.5 h-3.5" /> Plataforma SaaS Completa para Barbearias
            </span>

            <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white leading-[1.1]">
              Sua barbearia no controle total, com{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-amber-400 to-amber-600">
                agendamento online
              </span>{' '}
              em 15 segundos.
            </h1>

            <p className="text-zinc-400 text-sm sm:text-base mt-5 max-w-xl leading-relaxed">
              Elimine mensagens perdidas no WhatsApp. Seu cliente escolhe o corte, o barbeiro e o horário sozinho pelo link da sua bio — enquanto você acompanha lucro líquido, comissões e promoções no painel.
            </p>

            <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {demoSteps.map((item, idx) => {
                const active = demoStep === idx;
                return (
                  <button
                    key={item.stepNumber}
                    type="button"
                    onClick={() => { setDemoStep(idx); setIsPlaying(false); }}
                    className={`p-3.5 rounded-2xl border text-left transition-all ${
                      active
                        ? 'bg-amber-500/15 border-amber-500 shadow-lg shadow-amber-500/10'
                        : 'bg-zinc-900/60 border-zinc-800/80 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-5 h-5 rounded-md text-[11px] font-black flex items-center justify-center ${
                          active ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {item.stepNumber}
                      </span>
                      <span className={`text-xs font-black ${active ? 'text-white' : 'text-zinc-300'}`}>
                        {item.title}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-1.5 leading-snug">{item.caption}</p>
                  </button>
                );
              })}
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                onClick={() => handleRequestQuote()}
                className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-400 to-emerald-500 hover:from-emerald-300 hover:to-emerald-400 text-zinc-950 font-black text-xs sm:text-sm flex items-center gap-2 transition shadow-xl shadow-emerald-500/20"
              >
                <MessageCircle className="w-4 h-4" /> Solicitar Orçamento no WhatsApp
              </button>
              <button
                onClick={onOpenLogin}
                className="px-5 py-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-200 font-bold text-xs sm:text-sm flex items-center gap-2 transition"
              >
                <Shield className="w-4 h-4 text-amber-400" /> Já sou cliente
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="w-full max-w-[340px] rounded-[2.4rem] p-3 bg-gradient-to-b from-zinc-800 via-zinc-900 to-zinc-950 border border-zinc-700/80 shadow-[0_25px_70px_-15px_rgba(245,158,11,0.22)] relative">
              <div className="bg-zinc-950 rounded-[1.9rem] overflow-hidden border border-zinc-800/90">
                <div className="px-4 py-3 bg-zinc-900/90 border-b border-zinc-800 flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-rose-500/80" />
                    <span className="w-2 h-2 rounded-full bg-amber-400/80" />
                    <span className="w-2 h-2 rounded-full bg-emerald-500/80" />
                  </div>
                  <span className="text-[10px] font-bold text-zinc-400 bg-zinc-950 px-2.5 py-0.5 rounded-full border border-zinc-800">
                    navalha.io/b/dom-pedro
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsPlaying(!isPlaying)}
                    className="text-amber-400 hover:text-amber-300"
                    title={isPlaying ? 'Pausar animação' : 'Continuar animação'}
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  </button>
                </div>

                <div className="p-4 bg-gradient-to-r from-zinc-900 to-zinc-950 border-b border-zinc-800/80 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-amber-500 text-zinc-950 flex items-center justify-center font-black">
                      <Scissors className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-black text-white leading-none">BARBEARIA DOM PEDRO</p>
                      <p className="text-[10px] text-emerald-400 mt-1 flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                        Agendamento Online
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-black px-2 py-0.5 rounded bg-amber-500/15 text-amber-400">
                    Passo {demoStep + 1}/4
                  </span>
                </div>

                <div className="p-4 min-h-[295px] flex flex-col justify-between bg-zinc-950">
                  {demoStep === 0 && (
                    <div className="space-y-2.5">
                      <p className="text-[11px] font-black uppercase tracking-wider text-amber-400">
                        1. Escolha o Serviço
                      </p>
                      <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 flex justify-between items-center">
                        <div>
                          <p className="text-xs font-bold text-zinc-200">Corte Degradê Navalhado</p>
                          <p className="text-[10px] text-zinc-500">40 min</p>
                        </div>
                        <span className="text-xs font-bold text-zinc-300">R$ 45,00</span>
                      </div>
                      <div className="p-3 rounded-xl bg-amber-500/15 border-2 border-amber-500 flex justify-between items-center shadow-lg shadow-amber-500/10">
                        <div>
                          <p className="text-xs font-black text-white">Combo Corte + Barba ✓</p>
                          <p className="text-[10px] text-amber-300">60 min • Toalha quente</p>
                        </div>
                        <span className="text-xs font-black text-amber-400">R$ 70,00</span>
                      </div>
                      <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 flex justify-between items-center">
                        <div>
                          <p className="text-xs font-bold text-zinc-200">Barba & Ozonioterapia</p>
                          <p className="text-[10px] text-zinc-500">30 min</p>
                        </div>
                        <span className="text-xs font-bold text-zinc-300">R$ 35,00</span>
                      </div>
                    </div>
                  )}

                  {demoStep === 1 && (
                    <div className="space-y-2.5">
                      <p className="text-[11px] font-black uppercase tracking-wider text-amber-400">
                        2. Escolha o Barbeiro
                      </p>
                      <div className="p-3 rounded-xl bg-amber-500/15 border-2 border-amber-500 flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-amber-500 text-zinc-950 font-black text-xs flex items-center justify-center">
                            LA
                          </div>
                          <div>
                            <p className="text-xs font-black text-white">Lucas Almeida ✓</p>
                            <p className="text-[10px] text-amber-300">Barbeiro Master</p>
                          </div>
                        </div>
                        <span className="text-[10px] font-bold text-emerald-400">Disponível</span>
                      </div>
                      <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-zinc-800 text-zinc-300 font-black text-xs flex items-center justify-center">
                            RM
                          </div>
                          <div>
                            <p className="text-xs font-bold text-zinc-200">Rafael Martins</p>
                            <p className="text-[10px] text-zinc-500">Especialista em Degradê</p>
                          </div>
                        </div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-zinc-900/60 border border-zinc-800 text-[11px] text-zinc-400 text-center">
                        Serviço: <strong className="text-white">Combo Corte + Barba (R$ 70)</strong>
                      </div>
                    </div>
                  )}

                  {demoStep === 2 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <p className="text-[11px] font-black uppercase tracking-wider text-amber-400">
                          3. Horários de Hoje
                        </p>
                        <span className="text-[10px] text-zinc-400 font-bold">Lucas Almeida</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {['14:10', '14:50', '15:30', '16:10', '16:50', '17:30'].map((h) => {
                          const occupied = h === '14:10' || h === '16:50';
                          const picked = h === '15:30';
                          return (
                            <div
                              key={h}
                              className={`py-2 rounded-lg text-center text-xs font-bold border ${
                                occupied
                                  ? 'bg-zinc-900/40 border-zinc-900 text-zinc-600 line-through'
                                  : picked
                                  ? 'bg-amber-500 border-amber-400 text-zinc-950 font-black shadow-md shadow-amber-500/30'
                                  : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                              }`}
                            >
                              {h}
                            </div>
                          );
                        })}
                      </div>
                      <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-[11px] text-zinc-300">
                        Cliente: <strong className="text-white">Carlos Henrique</strong> • (82) 99888-1122
                      </div>
                    </div>
                  )}

                  {demoStep === 3 && (
                    <div className="text-center space-y-3 my-auto">
                      <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto">
                        <CheckCircle2 className="w-6 h-6" />
                      </div>
                      <div>
                        <p className="text-sm font-black text-white">Agendamento Confirmado!</p>
                        <p className="text-[11px] text-zinc-400 mt-0.5">
                          Hoje às <strong className="text-amber-400">15:30</strong> com Lucas Almeida
                        </p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-[11px] text-emerald-300 font-bold flex items-center justify-center gap-1.5">
                        <MessageCircle className="w-3.5 h-3.5" /> Comprovante enviado no WhatsApp
                      </div>
                    </div>
                  )}

                  <div className="pt-3 mt-3 border-t border-zinc-900 flex items-center justify-between gap-1.5">
                    {[0, 1, 2, 3].map((idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => { setDemoStep(idx); setIsPlaying(false); }}
                        className={`h-1.5 flex-1 rounded-full transition-all ${
                          demoStep === idx ? 'bg-amber-400' : 'bg-zinc-800'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <span className="text-[11px] text-zinc-500 mt-3 flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-amber-400" /> Demonstração interativa • Clique nos passos para testar
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-16 text-left">
          <div className="p-5 rounded-3xl bg-zinc-900/70 backdrop-blur border border-zinc-800/90 hover:border-amber-500/30 transition">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center mb-3">
              <Link2 className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-sm text-white">Link Exclusivo na Bio</h3>
            <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
              URL personalizada com o nome e a logo da sua barbearia e bloqueio automático de horários ocupados.
            </p>
          </div>
          <div className="p-5 rounded-3xl bg-zinc-900/70 backdrop-blur border border-zinc-800/90 hover:border-amber-500/30 transition">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center mb-3">
              <Megaphone className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-sm text-white">Carteira de Clientes & Promoções</h3>
            <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
              Todo cliente que agenda fica salvo automaticamente para você disparar promoções no WhatsApp.
            </p>
          </div>
          <div className="p-5 rounded-3xl bg-zinc-900/70 backdrop-blur border border-zinc-800/90 hover:border-amber-500/30 transition">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center mb-3">
              <TrendingUp className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-sm text-white">Financeiro & Comissões</h3>
            <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
              Fechamento automático de faturamento, repasse por barbeiro, despesas e estoque de produtos.
            </p>
          </div>
        </div>

        <section
          id="orcamento"
          className="mt-14 p-6 sm:p-8 rounded-3xl bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-950 border border-amber-500/30 shadow-2xl relative overflow-hidden"
        >
          <div className="absolute -right-12 -bottom-12 w-56 h-56 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center relative z-10">
            <div className="lg:col-span-6">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-bold mb-3">
                <MessageCircle className="w-3.5 h-3.5" /> Implantação Rápida • Suporte Direto
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-white leading-tight">
                Quer colocar o sistema na sua barbearia?
              </h2>
              <p className="text-xs sm:text-sm text-zinc-400 mt-2.5 leading-relaxed">
                Entregamos sua barbearia configurada com sua logo, link exclusivo, serviços e equipe cadastrados no mesmo dia. Fale direto com nosso consultor e peça seu orçamento.
              </p>
              <div className="mt-4 inline-flex items-center gap-2 text-sm font-black text-amber-400">
                <Phone className="w-4 h-4" /> WhatsApp Comercial: {COMMERCIAL_PHONE_DISPLAY}
              </div>
            </div>

            <form onSubmit={handleRequestQuote} className="lg:col-span-6 bg-zinc-950/90 border border-zinc-800 rounded-2xl p-5 space-y-3">
              <div>
                <label className="block text-[11px] font-bold uppercase text-zinc-400 mb-1">
                  Nome da sua Barbearia
                </label>
                <input
                  type="text"
                  value={quoteShopName}
                  onChange={(e) => setQuoteShopName(e.target.value)}
                  placeholder="Ex: Barbearia Estilo Livre"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-zinc-400 mb-1">
                  Tamanho da Equipe
                </label>
                <select
                  value={quoteBarbersCount}
                  onChange={(e) => setQuoteBarbersCount(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white focus:border-amber-500 focus:outline-none"
                >
                  <option value="1 cadeira (Autônomo)">1 cadeira (Barbeiro Autônomo)</option>
                  <option value="2 a 4 cadeiras">2 a 4 cadeiras</option>
                  <option value="5 ou mais cadeiras / Rede">5 ou mais cadeiras / Multi-unidades</option>
                </select>
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-400 to-emerald-500 hover:from-emerald-300 hover:to-emerald-400 text-zinc-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition shadow-lg shadow-emerald-500/20"
              >
                <Send className="w-4 h-4" /> Solicitar Orçamento ({COMMERCIAL_PHONE_DISPLAY})
              </button>
            </form>
          </div>
        </section>
      </main>

      <footer className="text-center text-xs text-zinc-600 py-5 border-t border-zinc-900">
        Navalha.io • Tecnologia para Barbearias Modernas • Contato: {COMMERCIAL_PHONE_DISPLAY}
      </footer>
    </div>
  );
}

/* ============================================================================
   3. CONSOLE SUPER ADMIN
   ============================================================================ */
function SuperAdminConsole({ tenants, onRefresh, onImpersonate, onCopyLink, onLogout, notify }) {
  const [showNewModal, setShowNewModal] = useState(false);
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [planId, setPlanId] = useState('pro');
  const [newEnabledModules, setNewEnabledModules] = useState({ ...DEFAULT_ENABLED_MODULES });
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState('');

  // Edição de dados da barbearia pelo Super Admin
  const [editingTenant, setEditingTenant] = useState(null);
  const [editShopName, setEditShopName] = useState('');
  const [editShopSlug, setEditShopSlug] = useState('');
  const [editOwnerName, setEditOwnerName] = useState('');
  const [editOwnerPhone, setEditOwnerPhone] = useState('');
  const [editPlanId, setEditPlanId] = useState('pro');
  const [editStatus, setEditStatus] = useState('active');
  const [editEnabledModules, setEditEnabledModules] = useState({ ...DEFAULT_ENABLED_MODULES });
  const [savingTenantEdit, setSavingTenantEdit] = useState(false);
  const [editTenantError, setEditTenantError] = useState('');

  const handleCreateBarbershop = async (e) => {
    e.preventDefault();
    setFormError('');
    setCreating(true);

    const { data: createdData, error } = await supabase.rpc('admin_create_barbershop', {
      p_shop_name: shopName,
      p_owner_name: ownerName,
      p_owner_email: ownerEmail,
      p_owner_phone: ownerPhone,
      p_password: ownerPassword,
      p_plan_id: planId,
    });

    if (error) {
      setCreating(false);
      setFormError(error.message);
      return;
    }

    // Salva as flags de módulos selecionadas no cadastro da nova barbearia
    const normalizedModules = normalizeEnabledModules(newEnabledModules);
    let createdTenantId =
      typeof createdData === 'string'
        ? createdData
        : createdData?.tenant_id || createdData?.id || null;

    if (!createdTenantId) {
      const { data: recentTenant } = await supabase
        .from('tenants')
        .select('id')
        .eq('owner_email', ownerEmail.trim())
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      createdTenantId = recentTenant?.id || null;
    }

    if (createdTenantId) {
      await supabase
        .from('tenants')
        .update({ enabled_modules: normalizedModules })
        .eq('id', createdTenantId);
    }

    setCreating(false);
    setShowNewModal(false);
    setShopName('');
    setOwnerName('');
    setOwnerEmail('');
    setOwnerPhone('');
    setOwnerPassword('');
    setNewEnabledModules({ ...DEFAULT_ENABLED_MODULES });
    notify('Barbearia cadastrada com link exclusivo e módulos configurados!');
    onRefresh();
  };

  const toggleStatus = async (tenant) => {
    const nextStatus = tenant.status === 'blocked' ? 'active' : 'blocked';
    await supabase.from('tenants').update({ status: nextStatus }).eq('id', tenant.id);
    notify(`Status de ${tenant.name} alterado para ${nextStatus}.`);
    onRefresh();
  };

  const openEditTenantModal = (tenant) => {
    setEditingTenant(tenant);
    setEditShopName(tenant.name || '');
    setEditShopSlug(tenant.slug || '');
    setEditOwnerName(tenant.owner_name || '');
    setEditOwnerPhone(tenant.owner_phone || '');
    setEditPlanId(tenant.plan_id || 'pro');
    setEditStatus(tenant.status || 'active');
    setEditEnabledModules(normalizeEnabledModules(tenant.enabled_modules));
    setEditTenantError('');
  };

  const handleSaveTenantEdit = async (e) => {
    e.preventDefault();
    if (!editingTenant) return;

    const cleanSlug = editShopSlug
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');

    if (!editShopName.trim() || !cleanSlug) {
      setEditTenantError('Preencha o nome da barbearia e um link válido.');
      return;
    }

    setSavingTenantEdit(true);
    setEditTenantError('');

    const { error } = await supabase
      .from('tenants')
      .update({
        name: editShopName.trim(),
        slug: cleanSlug,
        owner_name: editOwnerName.trim() || null,
        owner_phone: editOwnerPhone.trim() || null,
        plan_id: editPlanId,
        status: editStatus,
        enabled_modules: normalizeEnabledModules(editEnabledModules),
      })
      .eq('id', editingTenant.id);

    setSavingTenantEdit(false);

    if (error) {
      setEditTenantError(error.message || 'Não foi possível salvar os dados. Verifique se o link já está em uso.');
      return;
    }

    setEditingTenant(null);
    notify('Dados da barbearia atualizados com sucesso!');
    onRefresh();
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl bg-zinc-900/70 backdrop-blur border border-zinc-800">
        <div className="flex items-center gap-3">
          <BrandLogo subtitle="Console Master • Super Admin" />
          <span className="px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400 text-xs font-bold flex items-center gap-1">
            <Crown className="w-3.5 h-3.5" /> Admin Geral
          </span>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => { setFormError(''); setShowNewModal(true); }}
            className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-black flex items-center gap-1.5 transition shadow-lg shadow-amber-500/20"
          >
            <Plus className="w-4 h-4" /> Nova Barbearia
          </button>
          <button
            onClick={onLogout}
            className="px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-bold flex items-center gap-2 hover:border-zinc-700"
          >
            <LogOut className="w-4 h-4" /> Sair
          </button>
        </div>
      </header>

      <div className="my-6 bg-zinc-900/80 backdrop-blur border border-zinc-800 rounded-3xl overflow-hidden shadow-xl">
        <div className="p-5 border-b border-zinc-800 flex items-center justify-between">
          <h2 className="font-black text-sm uppercase tracking-wider text-white">
            Barbearias Credenciadas ({tenants.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-800 bg-zinc-950/50 text-[11px] text-zinc-400 uppercase tracking-wider">
                <th className="py-3.5 px-5">Barbearia</th>
                <th className="py-3.5 px-5">Proprietário</th>
                <th className="py-3.5 px-5">Link Exclusivo</th>
                <th className="py-3.5 px-5">Plano & Módulos</th>
                <th className="py-3.5 px-5 text-right">Ações Master</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80">
              {tenants.map((t) => (
                <tr key={t.id} className="hover:bg-zinc-800/30 transition">
                  <td className="py-4 px-5">
                    <div className="flex items-center gap-2.5">
                      {t.logo_url ? (
                        <img src={t.logo_url} alt={t.name} className="w-8 h-8 rounded-lg object-cover border border-zinc-700" />
                      ) : (
                        <div className="w-8 h-8 rounded-lg bg-zinc-800 text-amber-400 flex items-center justify-center">
                          <Scissors className="w-4 h-4" />
                        </div>
                      )}
                      <span className="font-bold text-white">{t.name}</span>
                    </div>
                  </td>
                  <td className="py-4 px-5">
                    <p className="text-zinc-200 font-medium">{t.owner_name}</p>
                    <p className="text-xs text-zinc-500">{t.owner_email}</p>
                    {t.owner_phone && (
                      <p className="text-[11px] text-amber-400/90 mt-0.5 flex items-center gap-1">
                        <Phone className="w-3 h-3" /> {t.owner_phone}
                      </p>
                    )}
                  </td>
                  <td className="py-4 px-5">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => onCopyLink(t.slug)}
                        className="px-3 py-1.5 rounded-xl bg-zinc-950 border border-zinc-800 hover:border-amber-500/50 text-xs text-amber-400 font-bold inline-flex items-center gap-1.5 transition"
                      >
                        <Copy className="w-3 h-3" /> /b/{t.slug}
                      </button>
                      <a
                        href={`/b/${t.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </td>
                  <td className="py-4 px-5">
                    <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 uppercase text-[11px] font-black">
                      {t.plan_id}
                    </span>
                    <div className="flex flex-wrap gap-1 mt-2 max-w-[240px]">
                      {TENANT_MODULES.map((m) => {
                        const on = isModuleEnabled(t, m.key);
                        return (
                          <span
                            key={m.key}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                              on
                                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                                : 'bg-zinc-950 border-zinc-800 text-zinc-600 line-through'
                            }`}
                          >
                            {m.shortLabel}
                          </span>
                        );
                      })}
                    </div>
                  </td>
                  <td className="py-4 px-5 text-right space-x-2 whitespace-nowrap">
                    <button
                      onClick={() => onImpersonate(t.id)}
                      className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-black inline-flex items-center gap-1.5 transition"
                    >
                      <Eye className="w-3.5 h-3.5" /> Gerenciar Painel
                    </button>
                    <button
                      onClick={() => openEditTenantModal(t)}
                      className="p-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-300 hover:border-amber-500/50 hover:text-amber-400 transition"
                      title="Editar dados e WhatsApp da barbearia"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => toggleStatus(t)}
                      className="p-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-300 hover:text-white transition"
                      title="Bloquear / Desbloquear"
                    >
                      {t.status === 'blocked' ? <Unlock className="w-4 h-4 text-emerald-400" /> : <Lock className="w-4 h-4" />}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm overflow-y-auto flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-zinc-900 border border-zinc-800 rounded-3xl p-7 shadow-2xl my-8">
            <div className="flex items-center justify-between mb-6">
              <BrandLogo subtitle="Cadastrar Nova Unidade e Acesso" />
              <button
                onClick={() => setShowNewModal(false)}
                className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateBarbershop} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">Nome da Barbearia</label>
                <input
                  type="text"
                  required
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="Ex: Barbearia Dom Pedro"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">Nome do Dono</label>
                  <input
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="João Silva"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">WhatsApp da Loja</label>
                  <input
                    type="text"
                    value={ownerPhone}
                    onChange={(e) => setOwnerPhone(e.target.value)}
                    placeholder="(82) 99999-0000"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">Plano Contratado</label>
                <select
                  value={planId}
                  onChange={(e) => setPlanId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                >
                  <option value="starter">Starter (1 Cadeira)</option>
                  <option value="pro">Pro (Equipe Completa)</option>
                  <option value="enterprise">Enterprise (Multi-unidades)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">E-mail de Login do Dono</label>
                <input
                  type="email"
                  required
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  placeholder="dono@barbearia.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">Senha Inicial de Acesso</label>
                <input
                  type="text"
                  required
                  minLength={6}
                  value={ownerPassword}
                  onChange={(e) => setOwnerPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                />
              </div>

              <TenantModuleFlagsSelector
                value={newEnabledModules}
                onChange={setNewEnabledModules}
              />

              {formError && (
                <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 p-3 rounded-xl">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={creating}
                className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-black text-sm transition flex items-center justify-center gap-2"
              >
                {creating && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{creating ? 'Criando Barbearia...' : 'Cadastrar Barbearia e Gerar Acesso'}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {editingTenant && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm overflow-y-auto flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-zinc-900 border border-zinc-800 rounded-3xl p-7 shadow-2xl my-8">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="font-black text-base text-white">Editar Barbearia</h3>
                <p className="text-xs text-zinc-400 mt-0.5">Atualize nome, link, proprietário e WhatsApp</p>
              </div>
              <button
                onClick={() => setEditingTenant(null)}
                className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTenantEdit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">Nome da Barbearia</label>
                <input
                  type="text"
                  required
                  value={editShopName}
                  onChange={(e) => setEditShopName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">Link Exclusivo (/b/...)</label>
                <input
                  type="text"
                  required
                  value={editShopSlug}
                  onChange={(e) => setEditShopSlug(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">Nome do Dono</label>
                  <input
                    type="text"
                    value={editOwnerName}
                    onChange={(e) => setEditOwnerName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">WhatsApp da Loja</label>
                  <input
                    type="text"
                    value={editOwnerPhone}
                    onChange={(e) => setEditOwnerPhone(e.target.value)}
                    placeholder="(82) 99999-0000"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">Plano</label>
                  <select
                    value={editPlanId}
                    onChange={(e) => setEditPlanId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                  >
                    <option value="starter">Starter</option>
                    <option value="pro">Pro</option>
                    <option value="enterprise">Enterprise</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                  >
                    <option value="active">Ativa</option>
                    <option value="blocked">Bloqueada</option>
                  </select>
                </div>
              </div>

              <TenantModuleFlagsSelector
                value={editEnabledModules}
                onChange={setEditEnabledModules}
              />

              {editTenantError && (
                <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 p-3 rounded-xl">
                  {editTenantError}
                </p>
              )}

              <button
                type="submit"
                disabled={savingTenantEdit}
                className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-black text-sm transition flex items-center justify-center gap-2"
              >
                {savingTenantEdit && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{savingTenantEdit ? 'Salvando...' : 'Salvar Alterações'}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
// === FIM DA PARTE 1 — COLE A PARTE 2 LOGO ABAIXO ===
// === INÍCIO DA PARTE 2 ===
/* ============================================================================
   4. PAINEL EXECUTIVO DO DONO DA BARBEARIA (E SUPER ADMIN)
   ============================================================================ */
function OwnerDashboardShell({
  authUser,
  profile,
  tenant,
  services,
  barbers,
  appointments,
  clients,
  products,
  expenses,
  productSales,
  cashSessions = [],
  cashMovements = [],
  onCopyLink,
  onRefresh,
  onLogout,
  notify,
}) {
  const [activeTab, setActiveTab] = useState('agenda');
  const [showManualBookingModal, setShowManualBookingModal] = useState(false);

  // Identidade Visual, Contato, Funcionamento & Regras de Cancelamento
  const [showBrandModal, setShowBrandModal] = useState(false);
  const [brandName, setBrandName] = useState(tenant?.name || '');
  const [brandSlug, setBrandSlug] = useState(tenant?.slug || '');
  const [brandOwnerName, setBrandOwnerName] = useState(tenant?.owner_name || '');
  const [brandOwnerPhone, setBrandOwnerPhone] = useState(tenant?.owner_phone || '');
  const [brandLogoUrl, setBrandLogoUrl] = useState(tenant?.logo_url || '');
  const [minCancelHours, setMinCancelHours] = useState(String(tenant?.min_cancel_hours ?? 2));
  const [workingDays, setWorkingDays] = useState(
    Array.isArray(tenant?.working_days) ? tenant.working_days : [1, 2, 3, 4, 5, 6]
  );
  const [openTime, setOpenTime] = useState(tenant?.open_time || '09:00');
  const [closeTime, setCloseTime] = useState(tenant?.close_time || '19:30');
  const [lunchStart, setLunchStart] = useState(tenant?.lunch_start || '12:00');
  const [lunchEnd, setLunchEnd] = useState(tenant?.lunch_end || '13:30');
  const [slotInterval, setSlotInterval] = useState(String(tenant?.slot_interval || 40));
  const [uploadingLogo, setUploadingLogo] = useState(false);

  // Repescagem de vaga cancelada no WhatsApp
  const [repescagemSlot, setRepescagemSlot] = useState(null);

  // Edição / Remarcação de Agendamento pelo Dono ou Superadmin
  const [editingApt, setEditingApt] = useState(null);
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editBarberId, setEditBarberId] = useState('');
  const [editServiceId, setEditServiceId] = useState('');
  const [editPaymentMethod, setEditPaymentMethod] = useState('pix');
  const [savingEdit, setSavingEdit] = useState(false);

  // Seleção em Massa e Disparo Promocional
  const [selectedClientIds, setSelectedClientIds] = useState([]);
  const [bulkQueue, setBulkQueue] = useState([]);
  const [bulkSentIds, setBulkSentIds] = useState([]);
  const [bulkWebhookSending, setBulkWebhookSending] = useState(false);

  const [webhookUrl, setWebhookUrl] = useState(tenant?.whatsapp_webhook_url || '');
  const [showWebhookConfig, setShowWebhookConfig] = useState(false);

  const [clientSearch, setClientSearch] = useState('');
  const [promoTemplate, setPromoTemplate] = useState(
    `Fala {nome}! Tudo certo? Passando para avisar que estamos com horários especiais essa semana aqui na ${tenant?.name || 'barbearia'}. Garanta seu horário pelo link: ${window.location.origin}/b/${tenant?.slug || ''}`
  );
  const [newClientName, setNewClientName] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');

  const [srvName, setSrvName] = useState('');
  const [srvPrice, setSrvPrice] = useState('');
  const [srvDuration, setSrvDuration] = useState('40');
  const [editingServiceId, setEditingServiceId] = useState(null);
  const [editPrice, setEditPrice] = useState('');

  const [barberName, setBarberName] = useState('');
  const [barberRole, setBarberRole] = useState('Barbeiro Sênior');
  const [barberCommission, setBarberCommission] = useState('50');

  const currentMonth = getLocalCurrentMonth();
  const todayStr = getLocalDateString();
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [agendaMonth, setAgendaMonth] = useState(currentMonth);
  const [agendaStatusFilter, setAgendaStatusFilter] = useState('all'); // 'all' | 'scheduled' | 'completed' | 'cancelled'
  const [agendaDayFilter, setAgendaDayFilter] = useState(null); // 'YYYY-MM-DD' ou null
  const [expDesc, setExpDesc] = useState('');
  const [expCategory] = useState('Aluguel / Contas');
  const [expAmount, setExpAmount] = useState('');

  const [prodName, setProdName] = useState('');
  const [prodCategory] = useState('Finalizadores');
  const [prodCost, setProdCost] = useState('');
  const [prodPrice, setProdPrice] = useState('');
  const [prodQty, setProdQty] = useState('');

  // Papéis e Permissões
  const isSuperAdmin = profile?.role === 'super_admin';
  const isManager = profile?.role === 'owner' || isSuperAdmin;
  const isBarber = profile?.role === 'barber' && !isSuperAdmin;

  // Flags de Módulos habilitados para esta barbearia
  const modServicos = isModuleEnabled(tenant, 'servicos');
  const modBarbeiros = isModuleEnabled(tenant, 'barbeiros');
  const modFluxoCaixa = isModuleEnabled(tenant, 'fluxo_caixa');
  const modFinanceiro = isModuleEnabled(tenant, 'financeiro');
  const modEstoque = isModuleEnabled(tenant, 'estoque');

  const activeBarbers = barbers.filter((b) => b.active !== false);
  const currentBarber =
    barbers.find((b) => (authUser?.id && b.user_id === authUser.id) || (profile?.barber_id && b.id === profile.barber_id)) || null;

  // Escopo de agendamentos (barbeiro vê só os seus; Dono e Super Admin veem todos)
  const scopedAppointments = isBarber
    ? appointments.filter((a) => currentBarber && a.barber_id === currentBarber.id)
    : appointments;

  // Gestão de Barbeiros: Comissões (Serviço + Produto), Edição & Contas Próprias
  const [barberProductCommission, setBarberProductCommission] = useState('10');
  const [barberEmail, setBarberEmail] = useState('');
  const [barberPassword, setBarberPassword] = useState('');
  const [createAccountOnAdd, setCreateAccountOnAdd] = useState(false);
  const [barberAccountLoading, setBarberAccountLoading] = useState(false);

  const [barberScheduleDraft, setBarberScheduleDraft] = useState(() =>
    buildDefaultBarberSchedule(tenant)
  );
  const [showScheduleOnAdd, setShowScheduleOnAdd] = useState(false);
  const [scheduleShiftFilter, setScheduleShiftFilter] = useState('all');

  const [editingBarber, setEditingBarber] = useState(null);
  const [editBarberName, setEditBarberName] = useState('');
  const [editBarberRole, setEditBarberRole] = useState('');
  const [editBarberCommission, setEditBarberCommission] = useState('50');
  const [editBarberProdCommission, setEditBarberProdCommission] = useState('10');
  const [editBarberSchedule, setEditBarberSchedule] = useState(() =>
    buildDefaultBarberSchedule(tenant)
  );

  const [accessModalBarber, setAccessModalBarber] = useState(null);
  const [accessEmail, setAccessEmail] = useState('');
  const [accessPassword, setAccessPassword] = useState('');

  const [resetPwdBarber, setResetPwdBarber] = useState(null);
  const [resetPwdValue, setResetPwdValue] = useState('');

  // Fluxo de Caixa por Barbeiro e Sessão / Turno
  const [selectedSessionId, setSelectedSessionId] = useState(null);
  const [showOpenSessionModal, setShowOpenSessionModal] = useState(false);
  const [openSessionBarberId, setOpenSessionBarberId] = useState('');
  const [openSessionShift, setOpenSessionShift] = useState('manha');
  const [openSessionFloat, setOpenSessionFloat] = useState('100');
  const [cashActionLoading, setCashActionLoading] = useState(false);

  // PDV de Lançamento na Sessão Aberta
  const [cashEntryType, setCashEntryType] = useState('service'); // 'service' | 'product' | 'suprimento' | 'sangria'
  const [cashPaymentMethod, setCashPaymentMethod] = useState('pix');
  const [cashSelectedServiceId, setCashSelectedServiceId] = useState('');
  const [cashSelectedProductId, setCashSelectedProductId] = useState('');
  const [cashEntryQty, setCashEntryQty] = useState('1');
  const [cashEntryUnitPrice, setCashEntryUnitPrice] = useState('');
  const [cashEntryDesc, setCashEntryDesc] = useState('');
  const [cashEntryClient, setCashEntryClient] = useState('');

  // Modal de Fechamento com Conferência de Gaveta
  const [closingSession, setClosingSession] = useState(null);
  const [closingCountedCash, setClosingCountedCash] = useState('');
  const [closingNotes, setClosingNotes] = useState('');

  // Filtros do Histórico de Sessões
  const [cashHistoryBarberFilter, setCashHistoryBarberFilter] = useState('all');
  const [cashHistoryStatusFilter, setCashHistoryStatusFilter] = useState('all'); // 'all' | 'open' | 'closed'

  // Garante que activeTab nunca fique preso em um módulo desativado
  useEffect(() => {
    const allowedTabs = isManager
      ? [
          'agenda',
          ...(modFluxoCaixa ? ['caixa'] : []),
          'clientes',
          ...(modServicos ? ['servicos'] : []),
          ...(modBarbeiros ? ['barbeiros'] : []),
          ...(modFinanceiro ? ['financeiro'] : []),
          ...(modEstoque ? ['estoque'] : []),
        ]
      : [
          'agenda',
          ...(modFluxoCaixa ? ['caixa'] : []),
        ];
    if (!allowedTabs.includes(activeTab)) {
      setActiveTab(allowedTabs[0] || 'agenda');
    }
  }, [activeTab, isManager, modFluxoCaixa, modServicos, modBarbeiros, modFinanceiro, modEstoque]);

  if (!tenant) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 text-center">
        <p className="text-zinc-300 font-semibold mb-4">Nenhuma unidade vinculada a este perfil.</p>
        <button onClick={onLogout} className="px-4 py-2 rounded-xl bg-amber-500 text-zinc-950 font-bold text-sm">
          Sair
        </button>
      </div>
    );
  }

  const handleUploadLogoFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    const ext = file.name.split('.').pop();
    const filePath = `${tenant.id}-${Date.now()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('barbershop-logos')
      .upload(filePath, file, { upsert: true });

    if (uploadError) {
      setUploadingLogo(false);
      notify('Erro ao enviar imagem: ' + uploadError.message);
      return;
    }

    const { data } = supabase.storage.from('barbershop-logos').getPublicUrl(filePath);
    setBrandLogoUrl(data.publicUrl);
    setUploadingLogo(false);
    notify('Logo carregada! Clique em Salvar Configurações.');
  };

  const handleSaveBrandIdentity = async (e) => {
    e.preventDefault();
    const cleanSlug = brandSlug
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');

    if (!brandName.trim() || !cleanSlug) return;

    const { error } = await supabase
      .from('tenants')
      .update({
        name: brandName.trim(),
        slug: cleanSlug,
        owner_name: brandOwnerName.trim() || null,
        owner_phone: brandOwnerPhone.trim() || null,
        logo_url: brandLogoUrl.trim() || null,
        min_cancel_hours: Number(minCancelHours) || 0,
        working_days: workingDays,
        open_time: openTime || '09:00',
        close_time: closeTime || '19:30',
        lunch_start: lunchStart || null,
        lunch_end: lunchEnd || null,
        slot_interval: Number(slotInterval) || 40,
      })
      .eq('id', tenant.id);

    if (error) {
      notify('Erro ao salvar configurações: ' + error.message);
      return;
    }

    setShowBrandModal(false);
    notify('Marca, contato e horários de funcionamento atualizados!');
    onRefresh();
  };

  const handleSaveWebhook = async (e) => {
    e.preventDefault();
    await supabase
      .from('tenants')
      .update({ whatsapp_webhook_url: webhookUrl.trim() || null })
      .eq('id', tenant.id);
    setShowWebhookConfig(false);
    notify('Configuração de Webhook WhatsApp salva!');
    onRefresh();
  };

  const handleAddClientManual = async (e) => {
    e.preventDefault();
    const digits = normalizePhoneForMatch(newClientPhone);
    if (!newClientName.trim() || !digits) return;

    const { error } = await supabase.from('clients').upsert(
      {
        tenant_id: tenant.id,
        name: newClientName.trim(),
        phone: newClientPhone.trim(),
        phone_clean: digits,
        total_visits: 1,
        last_visit: todayStr,
      },
      { onConflict: 'tenant_id,phone_clean' }
    );

    if (error) {
      notify('Erro ao salvar cliente: ' + error.message);
      return;
    }

    setNewClientName('');
    setNewClientPhone('');
    notify('Cliente adicionado à base!');
    onRefresh();
  };

  const handleDeleteClient = async (id) => {
    await supabase.from('clients').delete().eq('id', id);
    setSelectedClientIds((prev) => prev.filter((item) => item !== id));
    notify('Cliente removido da lista.');
    onRefresh();
  };

  const handleSendPromoWhatsApp = (client) => {
    const firstName = client.name.split(' ')[0];
    const personalizedText = promoTemplate.replace(/\{nome\}/gi, firstName);
    openWhatsAppMessage(client.phone, personalizedText);
  };

  // --- Funções de Edição / Remarcação de Agendamento ---
  const openEditAppointmentModal = (apt) => {
    setEditingApt(apt);
    setEditDate(apt.date || todayStr);
    setEditTime((apt.time || '09:00').slice(0, 5));
    setEditBarberId(apt.barber_id || '');
    setEditServiceId(apt.service_id || '');
    setEditPaymentMethod(apt.payment_method || 'pix');
  };

  const handleSaveAppointmentEdit = async (e) => {
    e.preventDefault();
    if (!editingApt || !editDate || !editTime) return;
    setSavingEdit(true);

    const chosenService = services.find((s) => s.id === editServiceId);
    const existingProductsTotal = Array.isArray(editingApt.selected_products)
      ? editingApt.selected_products.reduce((acc, item) => acc + parseSafeMoney(item.subtotal, 0), 0)
      : 0;
    const updatedTotal = chosenService
      ? parseSafeMoney(chosenService.price, 0) + existingProductsTotal
      : parseSafeMoney(editingApt.price_snapshot, 0);

    const preserveCompleted = editingApt.status === 'completed';

    const payload = {
      date: editDate,
      time: editTime,
      barber_id: editBarberId || null,
      service_id: editServiceId || editingApt.service_id,
      payment_method: editPaymentMethod,
      price_snapshot: updatedTotal,
      status: preserveCompleted ? 'completed' : 'scheduled',
      cancellation_reason: null,
    };

    const { error } = await supabase
      .from('appointments')
      .update(payload)
      .eq('id', editingApt.id);

    setSavingEdit(false);

    if (error) {
      notify('Erro ao atualizar agendamento: ' + error.message);
      return;
    }

    notify(`Horário atualizado para ${editDate} às ${editTime}!`);
    setEditingApt(null);
    onRefresh();
  };

  const handleNotifyRescheduleWhatsApp = (apt, newDate, newTime) => {
    const srv = services.find((s) => s.id === (editServiceId || apt.service_id));
    const brb = barbers.find((b) => b.id === (editBarberId || apt.barber_id));
    const msg = `Olá *${apt.client_name}*! Aqui é da *${tenant.name}* 💈\n\nSeu horário foi atualizado:\n✂️ *Serviço:* ${srv?.name || 'Atendimento'}\n👤 *Profissional:* ${brb?.name || 'Equipe'}\n📅 *Nova Data:* ${newDate} às *${newTime}*\n\nTe aguardamos!`;
    openWhatsAppMessage(apt.client_phone, msg);
  };

  const bookedTimesForEdit = editingApt
    ? getBookedTimesForCapacity({
        appointments,
        barbers,
        date: editDate,
        selectedBarberId: editBarberId,
        ignoreAppointmentId: editingApt.id,
      })
    : [];

  // --- Funções de Seleção em Massa & Disparo Promocional ---
  const toggleSelectClient = (id) => {
    setSelectedClientIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllClients = () => {
    const visibleIds = filteredClients.map((c) => c.id);
    const allSelected =
      visibleIds.length > 0 && visibleIds.every((id) => selectedClientIds.includes(id));
    if (allSelected) {
      setSelectedClientIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedClientIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleStartBulkQueue = () => {
    const targets = clients.filter((c) => selectedClientIds.includes(c.id));
    if (targets.length === 0) {
      notify('Selecione pelo menos um cliente para disparar.');
      return;
    }
    setBulkSentIds([]);
    setBulkQueue(targets);
  };

  const handleSendBulkQueueItem = (client) => {
    handleSendPromoWhatsApp(client);
    setBulkSentIds((prev) => (prev.includes(client.id) ? prev : [...prev, client.id]));
  };

  const handleSendNextInQueue = () => {
    const nextClient = bulkQueue.find((c) => !bulkSentIds.includes(c.id));
    if (!nextClient) {
      notify('Todos os clientes da fila já foram enviados!');
      return;
    }
    handleSendBulkQueueItem(nextClient);
  };

  const handleBulkPromoWebhook = async () => {
    if (!tenant?.whatsapp_webhook_url) {
      notify('Configure primeiro a URL do Webhook WhatsApp.');
      return;
    }
    const targets = clients.filter((c) => selectedClientIds.includes(c.id));
    if (targets.length === 0) {
      notify('Selecione pelo menos um cliente.');
      return;
    }
    setBulkWebhookSending(true);
    let sent = 0;
    for (const client of targets) {
      const firstName = client.name.split(' ')[0];
      const personalizedText = promoTemplate.replace(/\{nome\}/gi, firstName);
      try {
        await fetch(tenant.whatsapp_webhook_url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            event: 'promo.bulk_dispatch',
            barbershop_name: tenant.name,
            client_name: client.name,
            client_phone: formatWhatsAppNumber(client.phone),
            message: personalizedText,
          }),
        });
        sent++;
      } catch (_) {}
    }
    setBulkWebhookSending(false);
    notify(`Disparo automático via Webhook concluído para ${sent} de ${targets.length} clientes!`);
  };

  const handleConfirmAppointmentWhatsApp = (apt) => {
    const srv = services.find((s) => s.id === apt.service_id);
    const brb = barbers.find((b) => b.id === apt.barber_id);
    const paymentLabel = apt.payment_method ? `\n💳 *Pagamento:* ${getPaymentMethodInfo(apt.payment_method).label}` : '';
    const msg = `Olá *${apt.client_name}*! Aqui é da *${tenant.name}* 💈\n\nConfirmando seu horário:\n✂️ *Serviço:* ${srv?.name || 'Atendimento'}\n👤 *Profissional:* ${brb?.name || 'Equipe'}\n📅 *Data:* ${apt.date} às *${apt.time?.slice(0, 5)}*${paymentLabel}\n\nTe aguardamos!`;
    openWhatsAppMessage(apt.client_phone, msg);
  };

  const handleNotifyCancellationWhatsApp = (apt) => {
    const msg = `Olá *${apt.client_name}*, aqui é da *${tenant.name}*. Confirmamos o cancelamento do seu horário do dia *${apt.date}* às *${apt.time?.slice(0, 5)}*. Quando quiser reagendar, acesse: ${window.location.origin}/b/${tenant.slug}`;
    openWhatsAppMessage(apt.client_phone, msg);
  };

  const handleOpenRepescagem = (apt) => {
    const brb = barbers.find((b) => b.id === apt.barber_id);
    const text = `Fala {nome}! Liberou um horário aqui na *${tenant.name}* para *${apt.date}* às *${apt.time?.slice(0, 5)}*${brb ? ` com ${brb.name}` : ''}. Quer garantir essa vaga? Agende direto: ${window.location.origin}/b/${tenant.slug}`;
    setPromoTemplate(text);
    setRepescagemSlot({ date: apt.date, time: apt.time?.slice(0, 5) });
    setActiveTab('clientes');
    notify('Texto de vaga liberada carregado! Escolha o cliente para disparar.');
  };

  const postAppointmentToCashSession = async (apt, preferredSession = null) => {
    if (!modFluxoCaixa) {
      return { ok: false, reason: 'module_disabled' };
    }

    // 1. Resolve a sessão aberta diretamente no Supabase (evita estado desatualizado)
    let openSess = preferredSession;

    if (!openSess) {
      if (apt.barber_id) {
        const { data, error } = await supabase
          .from('cash_sessions')
          .select('*')
          .eq('tenant_id', tenant.id)
          .eq('barber_id', apt.barber_id)
          .eq('status', 'open')
          .maybeSingle();

        if (error) {
          console.error('Erro ao consultar sessão aberta:', error);
          return { ok: false, reason: 'error', message: error.message };
        }
        openSess = data;
      } else {
        // Agendamento "Sem preferência": usa caixa do barbeiro logado ou única sessão aberta
        const { data: openList, error } = await supabase
          .from('cash_sessions')
          .select('*')
          .eq('tenant_id', tenant.id)
          .eq('status', 'open');

        if (error) {
          console.error('Erro ao consultar sessões abertas:', error);
          return { ok: false, reason: 'error', message: error.message };
        }

        if (currentBarber) {
          openSess = (openList || []).find((s) => s.barber_id === currentBarber.id) || null;
        }
        if (!openSess && (openList || []).length === 1) {
          openSess = openList[0];
        }
      }
    }

    if (!openSess) {
      return { ok: false, reason: 'no_open_session' };
    }

    // 2. Evita duplicidade consultando direto no banco
    const { data: existingMovs, error: checkErr } = await supabase
      .from('cash_movements')
      .select('id')
      .eq('tenant_id', tenant.id)
      .eq('appointment_id', apt.id)
      .limit(1);

    if (checkErr) {
      console.error('Erro ao verificar duplicidade no caixa:', checkErr);
      return { ok: false, reason: 'error', message: checkErr.message };
    }

    if (existingMovs && existingMovs.length > 0) {
      return { ok: true, alreadyPosted: true, session: openSess };
    }

    // 3. Calcula separadamente serviço e produtos extras com suas respectivas comissões
    const targetBarberId = openSess.barber_id || apt.barber_id;
    const brb = barbers.find((b) => b.id === targetBarberId);
    const srv = services.find((s) => s.id === apt.service_id);
    const extraProducts = Array.isArray(apt.selected_products) ? apt.selected_products : [];
    const productsTotal = extraProducts.reduce(
      (acc, item) => acc + Number(item.subtotal || (Number(item.unit_price || 0) * Number(item.quantity || 1))),
      0
    );

    const totalSnapshot = Number(apt.price_snapshot ?? srv?.price ?? 0);
    const serviceAmt = Number(
      Math.max(0, extraProducts.length > 0 ? totalSnapshot - productsTotal : totalSnapshot).toFixed(2)
    );

    const srvCommPct = Number(brb?.commission_percent || 0);
    const srvCommAmt = Number(((serviceAmt * srvCommPct) / 100).toFixed(2));
    const prodCommPct = Number(brb?.product_commission_percent ?? 0);

    const normalizedPm = ['pix', 'credit_card', 'debit_card', 'cash'].includes(apt.payment_method)
      ? apt.payment_method
      : 'pix';

    const rowsToInsert = [];

    if (serviceAmt > 0 || extraProducts.length === 0) {
      rowsToInsert.push({
        tenant_id: tenant.id,
        session_id: openSess.id,
        barber_id: targetBarberId,
        entry_type: 'service',
        payment_method: normalizedPm,
        service_id: apt.service_id || null,
        appointment_id: apt.id,
        description: srv?.name ? `${srv.name} (Agenda)` : 'Atendimento Agenda',
        quantity: 1,
        unit_price: serviceAmt,
        amount: serviceAmt,
        commission_percent: srvCommPct,
        commission_amount: srvCommAmt,
        client_name: apt.client_name || null,
        created_by: authUser?.id || null,
      });
    }

    for (const item of extraProducts) {
      const qty = Math.max(1, Number(item.quantity || 1));
      const unitPrice = Number(item.unit_price || 0);
      const itemTotal = Number((item.subtotal ?? unitPrice * qty).toFixed(2));
      const itemCommAmt = Number(((itemTotal * prodCommPct) / 100).toFixed(2));

      rowsToInsert.push({
        tenant_id: tenant.id,
        session_id: openSess.id,
        barber_id: targetBarberId,
        entry_type: 'product',
        payment_method: normalizedPm,
        product_id: item.product_id || null,
        appointment_id: apt.id,
        description: `${item.name || 'Produto'} (Agenda)`,
        quantity: qty,
        unit_price: unitPrice,
        amount: itemTotal,
        commission_percent: prodCommPct,
        commission_amount: itemCommAmt,
        client_name: apt.client_name || null,
        created_by: authUser?.id || null,
      });
    }

    const { error: mvErr } = await supabase.from('cash_movements').insert(rowsToInsert);
    if (mvErr) {
      console.error('Erro ao inserir em cash_movements:', mvErr);
      return { ok: false, reason: 'error', message: mvErr.message };
    }

    // Vincula cash_session_id (e barber_id se estava vazio) sem travar caso coluna opcional não exista
    const aptPatch = { cash_session_id: openSess.id };
    if (!apt.barber_id && targetBarberId) {
      aptPatch.barber_id = targetBarberId;
    }
    const { error: linkErr } = await supabase
      .from('appointments')
      .update(aptPatch)
      .eq('id', apt.id);

    if (linkErr) {
      console.warn('Lançado no caixa, mas não foi possível atualizar cash_session_id no agendamento:', linkErr.message);
    }

    return { ok: true, alreadyPosted: false, session: openSess };
  };

  const updateAppointmentStatus = async (apt, nextStatus) => {
    const payload = { status: nextStatus };
    if (nextStatus === 'cancelled') {
      payload.cancellation_reason = 'Cancelado pela barbearia';
      payload.cash_session_id = null;
    } else if (nextStatus === 'no_show') {
      payload.cancellation_reason = 'Cliente faltou (No-show)';
      payload.cash_session_id = null;
    }

    const { error: aptErr } = await supabase
      .from('appointments')
      .update(payload)
      .eq('id', apt.id);

    if (aptErr) {
      notify('Erro ao atualizar agendamento: ' + aptErr.message);
      return;
    }

    // Se saiu de concluído para cancelado/falta, estorna o lançamento automático do caixa
    if ((nextStatus === 'cancelled' || nextStatus === 'no_show') && modFluxoCaixa) {
      await supabase
        .from('cash_movements')
        .delete()
        .eq('tenant_id', tenant.id)
        .eq('appointment_id', apt.id);
    }

    // Estorna automaticamente o estoque e remove venda em product_sales ao cancelar ou marcar falta
    if (
      (nextStatus === 'cancelled' || nextStatus === 'no_show') &&
      apt.status !== 'cancelled' &&
      apt.status !== 'no_show' &&
      Array.isArray(apt.selected_products) &&
      apt.selected_products.length > 0
    ) {
      for (const item of apt.selected_products) {
        const prodId = item.product_id || item.id;
        const qty = Math.max(0, Number(item.quantity || 0));
        if (!prodId || qty <= 0) continue;

        const { data: freshProd } = await supabase
          .from('products')
          .select('id, stock_qty')
          .eq('id', prodId)
          .maybeSingle();

        if (freshProd) {
          await supabase
            .from('products')
            .update({ stock_qty: Number(freshProd.stock_qty || 0) + qty })
            .eq('id', prodId);
        }

        const { data: matchingSale } = await supabase
          .from('product_sales')
          .select('id')
          .eq('tenant_id', tenant.id)
          .eq('product_id', prodId)
          .eq('quantity', qty)
          .order('sold_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (matchingSale?.id) {
          await supabase.from('product_sales').delete().eq('id', matchingSale.id);
        }
      }
    }

    // Incrementa contador de faltas (no-show) na ficha do cliente
    if (nextStatus === 'no_show' && apt.client_phone) {
      const digits = normalizePhoneForMatch(apt.client_phone);
      const matchedClient = clients.find(
        (c) => normalizePhoneForMatch(c.phone_clean || c.phone) === digits
      );
      if (matchedClient) {
        await supabase
          .from('clients')
          .update({ no_show_count: (matchedClient.no_show_count || 0) + 1 })
          .eq('id', matchedClient.id);
      }
    }

    if (nextStatus === 'completed') {
      const cashResult = await postAppointmentToCashSession(apt);
      if (cashResult.ok) {
        notify(
          cashResult.alreadyPosted
            ? 'Atendimento concluído (já constava no caixa).'
            : 'Atendimento concluído e lançado no caixa aberto!'
        );
      } else if (cashResult.reason === 'no_open_session') {
        notify('Atendimento concluído! Nenhum caixa aberto para este barbeiro (você pode puxar depois na aba Fluxo de Caixa).');
      } else if (cashResult.reason === 'error') {
        notify('Atendimento concluído, mas falhou ao lançar no caixa: ' + cashResult.message);
      } else {
        notify('Atendimento concluído!');
      }
    } else if (nextStatus === 'no_show') {
      notify('Falta (No-show) registrada no histórico do cliente.');
    } else {
      notify('Agendamento cancelado e horário liberado.');
    }

    onRefresh();
  };

  const handleDeleteAppointment = async (apt) => {
    if (!window.confirm(`Excluir permanentemente o agendamento de ${apt.client_name}?`)) return;

    // Estorna lançamentos no fluxo de caixa vinculados a este agendamento (se houver)
    if (modFluxoCaixa) {
      const { error: delMovErr } = await supabase
        .from('cash_movements')
        .delete()
        .eq('tenant_id', tenant.id)
        .eq('appointment_id', apt.id);

      if (delMovErr) {
        console.warn('Não foi possível remover lançamento no caixa:', delMovErr.message);
      }
    }

    if (
      apt.status !== 'cancelled' &&
      apt.status !== 'no_show' &&
      Array.isArray(apt.selected_products) &&
      apt.selected_products.length > 0
    ) {
      for (const item of apt.selected_products) {
        const prodId = item.product_id || item.id;
        const qty = Math.max(0, Number(item.quantity || 0));
        if (!prodId || qty <= 0) continue;

        const { data: freshProd } = await supabase
          .from('products')
          .select('id, stock_qty')
          .eq('id', prodId)
          .maybeSingle();

        if (freshProd) {
          await supabase
            .from('products')
            .update({ stock_qty: Number(freshProd.stock_qty || 0) + qty })
            .eq('id', prodId);
        }
        const { data: matchingSale } = await supabase
          .from('product_sales')
          .select('id')
          .eq('tenant_id', tenant.id)
          .eq('product_id', prodId)
          .eq('sold_at', apt.date)
          .eq('quantity', qty)
          .limit(1)
          .maybeSingle();

        if (matchingSale?.id) {
          await supabase.from('product_sales').delete().eq('id', matchingSale.id);
        }
      }
    }

    const { error } = await supabase.from('appointments').delete().eq('id', apt.id);
    if (error) {
      notify('Erro ao excluir agendamento: ' + error.message);
      return;
    }
    notify('Agendamento excluído permanentemente e valores estornados.');
    onRefresh();
  };

  const handleAddService = async (e) => {
    e.preventDefault();
    const parsedPrice = parseSafeMoney(srvPrice, NaN);
    const parsedDuration = parseInt(srvDuration, 10);
    if (!srvName.trim() || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
      notify('Informe um nome e um preço válido para o serviço.');
      return;
    }
    await supabase.from('services').insert({
      tenant_id: tenant.id,
      name: srvName.trim(),
      price: parsedPrice,
      duration: Number.isFinite(parsedDuration) && parsedDuration > 0 ? parsedDuration : 40,
      active: true,
    });
    setSrvName('');
    setSrvPrice('');
    notify('Serviço cadastrado!');
    onRefresh();
  };

  const handleSaveServicePrice = async (id) => {
    const parsedPrice = parseSafeMoney(editPrice, NaN);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      notify('Informe um valor numérico válido.');
      return;
    }
    await supabase.from('services').update({ price: parsedPrice }).eq('id', id);
    setEditingServiceId(null);
    notify('Valor atualizado!');
    onRefresh();
  };

  const handleDeleteService = async (id) => {
    await supabase.from('services').update({ active: false }).eq('id', id);
    notify('Serviço removido.');
    onRefresh();
  };

  const handleSeedDefaultServices = async () => {
    const defaults = [
      { name: 'Corte Degradê / Social', price: 45, duration: 40 },
      { name: 'Barba Completa (Toalha Quente)', price: 35, duration: 30 },
      { name: 'Combo Corte + Barba', price: 70, duration: 60 },
      { name: 'Sobrancelha na Navalha', price: 15, duration: 15 },
      { name: 'Pezinho / Acabamento', price: 20, duration: 15 },
      { name: 'Hidratação & Ozonioterapia', price: 50, duration: 35 },
    ];
    const toInsert = defaults
      .filter((d) => !services.some((s) => s.name.toLowerCase() === d.name.toLowerCase()))
      .map((d) => ({ ...d, tenant_id: tenant.id, active: true }));

    if (toInsert.length === 0) {
      notify('Os serviços principais já estão cadastrados.');
      return;
    }
    await supabase.from('services').insert(toInsert);
    notify(`${toInsert.length} serviços padrão adicionados!`);
    onRefresh();
  };

  const handleAddBarber = async (e) => {
    e.preventDefault();
    if (!barberName.trim()) return;
    setBarberAccountLoading(true);
    try {
      const srvComm = Math.min(100, Math.max(0, Number(barberCommission) || 0));
      const prodComm = Math.min(100, Math.max(0, Number(barberProductCommission) || 0));
      const finalSchedule = normalizeBarberSchedule(barberScheduleDraft, tenant);

      if (createAccountOnAdd) {
        if (!barberEmail.trim() || barberPassword.length < 6) {
          notify('Informe um e-mail válido e senha com no mínimo 6 caracteres.');
          return;
        }
        const { data, error } = await supabase.rpc('manage_create_barber_account', {
          p_tenant_id: tenant.id,
          p_name: barberName.trim(),
          p_email: barberEmail.trim().toLowerCase(),
          p_password: barberPassword,
          p_barber_id: null,
        });
        if (error) {
          notify('Erro ao criar conta do barbeiro: ' + error.message);
          return;
        }
        const createdId = data?.barber_id || data?.id || null;
        if (createdId) {
          await supabase
            .from('barbers')
            .update({
              email: barberEmail.trim().toLowerCase(),
              role_title: barberRole.trim() || 'Barbeiro',
              commission_percent: srvComm,
              product_commission_percent: prodComm,
              work_schedule: finalSchedule,
            })
            .eq('id', createdId);
        }
        notify('Barbeiro cadastrado com escala semanal, comissões e login próprio!');
      } else {
        const { error } = await supabase.from('barbers').insert({
          tenant_id: tenant.id,
          name: barberName.trim(),
          role_title: barberRole.trim() || 'Barbeiro',
          commission_percent: srvComm,
          product_commission_percent: prodComm,
          work_schedule: finalSchedule,
          active: true,
        });
        if (error) {
          notify('Erro ao cadastrar barbeiro: ' + error.message);
          return;
        }
        notify('Barbeiro adicionado à equipe com quadro semanal!');
      }

      setBarberName('');
      setBarberEmail('');
      setBarberPassword('');
      setCreateAccountOnAdd(false);
      setShowScheduleOnAdd(false);
      setBarberScheduleDraft(buildDefaultBarberSchedule(tenant));
      onRefresh();
    } finally {
      setBarberAccountLoading(false);
    }
  };

  const openEditBarberModal = (b) => {
    setEditingBarber(b);
    setEditBarberName(b.name || '');
    setEditBarberRole(b.role_title || 'Barbeiro');
    setEditBarberCommission(String(b.commission_percent ?? 50));
    setEditBarberProdCommission(String(b.product_commission_percent ?? 10));
    setEditBarberSchedule(normalizeBarberSchedule(b.work_schedule, tenant));
  };

  const handleSaveEditBarber = async (e) => {
    e.preventDefault();
    if (!editingBarber || !editBarberName.trim()) return;
    setBarberAccountLoading(true);
    try {
      const { error } = await supabase
        .from('barbers')
        .update({
          name: editBarberName.trim(),
          role_title: editBarberRole.trim() || 'Barbeiro',
          commission_percent: Math.min(100, Math.max(0, Number(editBarberCommission) || 0)),
          product_commission_percent: Math.min(
            100,
            Math.max(0, Number(editBarberProdCommission) || 0)
          ),
          work_schedule: normalizeBarberSchedule(editBarberSchedule, tenant),
        })
        .eq('id', editingBarber.id);

      if (error) {
        notify('Erro ao atualizar barbeiro: ' + error.message);
        return;
      }
      setEditingBarber(null);
      notify('Dados, comissões e quadro semanal atualizados!');
      onRefresh();
    } finally {
      setBarberAccountLoading(false);
    }
  };

  const handleLinkBarberAccount = async (e) => {
    e.preventDefault();
    if (!accessModalBarber) return;
    if (!accessEmail.trim() || accessPassword.length < 6) {
      notify('Informe um e-mail válido e senha com no mínimo 6 caracteres.');
      return;
    }
    setBarberAccountLoading(true);
    try {
      const { error } = await supabase.rpc('manage_create_barber_account', {
        p_tenant_id: tenant.id,
        p_name: accessModalBarber.name,
        p_email: accessEmail.trim().toLowerCase(),
        p_password: accessPassword,
        p_barber_id: accessModalBarber.id,
      });
      if (error) {
        notify('Erro ao criar acesso: ' + error.message);
        return;
      }
      await supabase
        .from('barbers')
        .update({ email: accessEmail.trim().toLowerCase() })
        .eq('id', accessModalBarber.id);

      setAccessModalBarber(null);
      setAccessEmail('');
      setAccessPassword('');
      notify(`Acesso criado para ${accessModalBarber.name}!`);
      onRefresh();
    } finally {
      setBarberAccountLoading(false);
    }
  };

  const handleToggleBarberAccount = async (barber) => {
    const nextActive = barber.active === false;
    setBarberAccountLoading(true);
    try {
      if (barber.user_id) {
        const { error } = await supabase.rpc('manage_toggle_barber_account', {
          p_tenant_id: tenant.id,
          p_barber_id: barber.id,
          p_active: nextActive,
        });
        if (error) {
          notify('Erro ao atualizar acesso: ' + error.message);
          return;
        }
      } else {
        await supabase.from('barbers').update({ active: nextActive }).eq('id', barber.id);
      }
      notify(nextActive ? `${barber.name} reativado!` : `${barber.name} bloqueado e desconectado.`);
      onRefresh();
    } finally {
      setBarberAccountLoading(false);
    }
  };

  const handleResetBarberPassword = async (e) => {
    e.preventDefault();
    if (!resetPwdBarber) return;
    if (resetPwdValue.length < 6) {
      notify('A nova senha deve ter no mínimo 6 caracteres.');
      return;
    }
    setBarberAccountLoading(true);
    try {
      const { error } = await supabase.rpc('manage_reset_barber_password', {
        p_tenant_id: tenant.id,
        p_barber_id: resetPwdBarber.id,
        p_new_password: resetPwdValue,
      });
      if (error) {
        notify('Erro ao redefinir senha: ' + error.message);
        return;
      }
      setResetPwdBarber(null);
      setResetPwdValue('');
      notify(`Senha de ${resetPwdBarber.name} atualizada com sucesso!`);
    } finally {
      setBarberAccountLoading(false);
    }
  };

  // --- Fluxo de Caixa por Barbeiro e Sessão / Turno ---
  const scopedCashSessions = isBarber
    ? cashSessions.filter((cs) => currentBarber && cs.barber_id === currentBarber.id)
    : cashSessions;

  const openCashSessions = scopedCashSessions.filter((cs) => cs.status === 'open');

  const computeSessionSummary = (session) => {
    const movs = cashMovements.filter((m) => m.session_id === session.id);
    const totalServices = movs
      .filter((m) => m.entry_type === 'service')
      .reduce((acc, m) => acc + Number(m.amount || 0), 0);
    const totalProducts = movs
      .filter((m) => m.entry_type === 'product')
      .reduce((acc, m) => acc + Number(m.amount || 0), 0);
    const totalSales = totalServices + totalProducts;

    const salesMovs = movs.filter((m) => m.entry_type === 'service' || m.entry_type === 'product');
    const totalPix = salesMovs
      .filter((m) => m.payment_method === 'pix')
      .reduce((acc, m) => acc + Number(m.amount || 0), 0);
    const totalCard = salesMovs
      .filter((m) => m.payment_method === 'credit_card' || m.payment_method === 'debit_card')
      .reduce((acc, m) => acc + Number(m.amount || 0), 0);
    const totalCash = salesMovs
      .filter((m) => m.payment_method === 'cash')
      .reduce((acc, m) => acc + Number(m.amount || 0), 0);

    const totalSuprimentos = movs
      .filter((m) => m.entry_type === 'suprimento')
      .reduce((acc, m) => acc + Number(m.amount || 0), 0);
    const totalSangrias = movs
      .filter((m) => m.entry_type === 'sangria')
      .reduce((acc, m) => acc + Number(m.amount || 0), 0);

    const openingAmount = Number(session.opening_amount || 0);
    const expectedCash = openingAmount + totalCash + totalSuprimentos - totalSangrias;

    const barberCommissionTotal = movs.reduce((acc, m) => acc + Number(m.commission_amount || 0), 0);
    const houseNet = totalSales - barberCommissionTotal;

    return {
      movements: movs,
      openingAmount,
      totalServices,
      totalProducts,
      totalSales,
      totalPix,
      totalCard,
      totalCash,
      totalSuprimentos,
      totalSangrias,
      expectedCash,
      barberCommissionTotal,
      houseNet,
    };
  };

  const activeCashSession =
    openCashSessions.find((s) => s.id === selectedSessionId) || openCashSessions[0] || null;
  const activeCashSummary = activeCashSession ? computeSessionSummary(activeCashSession) : null;
  const activeCashBarber = activeCashSession
    ? barbers.find((b) => b.id === activeCashSession.barber_id) || null
    : null;

  const availableBarbersForOpen = activeBarbers.filter(
    (b) => !cashSessions.some((cs) => cs.barber_id === b.id && cs.status === 'open')
  );

  const handleOpenCashSessionModal = () => {
    if (isBarber) {
      if (!currentBarber) {
        notify('Sua conta ainda não está vinculada a um barbeiro ativo.');
        return;
      }
      if (openCashSessions.length > 0) {
        notify('Você já possui uma sessão de caixa aberta.');
        return;
      }
      setOpenSessionBarberId(currentBarber.id);
    } else {
      if (availableBarbersForOpen.length === 0) {
        notify('Todos os barbeiros ativos já estão com sessão aberta (ou não há barbeiros ativos).');
        return;
      }
      setOpenSessionBarberId(availableBarbersForOpen[0].id);
    }
    const hour = new Date().getHours();
    setOpenSessionShift(hour < 12 ? 'manha' : hour < 18 ? 'tarde' : 'noite');
    setOpenSessionFloat('100');
    setShowOpenSessionModal(true);
  };

  const handleCreateCashSession = async (e) => {
    e.preventDefault();
    const targetBarberId = isBarber ? currentBarber?.id : openSessionBarberId;
    if (!targetBarberId) {
      notify('Selecione o barbeiro para abrir a sessão.');
      return;
    }
    setCashActionLoading(true);
    try {
      const openingVal = Math.max(0, parseSafeMoney(openSessionFloat, 0));
      const { data, error } = await supabase
        .from('cash_sessions')
        .insert({
          tenant_id: tenant.id,
          barber_id: targetBarberId,
          shift_label: openSessionShift,
          status: 'open',
          opening_amount: openingVal,
          expected_cash: openingVal,
          opened_by: authUser?.id || null,
        })
        .select()
        .single();

      if (error) {
        notify(
          error.message?.includes('idx_cash_sessions_one_open_per_barber')
            ? 'Este barbeiro já possui uma sessão aberta.'
            : 'Erro ao abrir sessão: ' + error.message
        );
        return;
      }

      setShowOpenSessionModal(false);
      if (data?.id) setSelectedSessionId(data.id);
      notify('Sessão de caixa aberta com sucesso!');
      onRefresh();
    } finally {
      setCashActionLoading(false);
    }
  };

  const handleAddCashMovement = async (e) => {
    e.preventDefault();
    if (!activeCashSession || activeCashSession.status !== 'open') {
      notify('Abra ou selecione uma sessão de caixa aberta primeiro.');
      return;
    }

    const sessionBarber = barbers.find((b) => b.id === activeCashSession.barber_id);
    const qty = Math.max(1, parseInt(cashEntryQty, 10) || 1);
    const unitVal = parseSafeMoney(cashEntryUnitPrice, 0);

    if (cashEntryType === 'service') {
      if (!cashSelectedServiceId && !cashEntryDesc.trim()) {
        notify('Selecione um serviço ou informe a descrição.');
        return;
      }
      if (unitVal <= 0) {
        notify('Informe um valor válido para o serviço.');
        return;
      }
    } else if (cashEntryType === 'product') {
      const prod = products.find((p) => p.id === cashSelectedProductId);
      if (!prod) {
        notify('Selecione um produto do estoque.');
        return;
      }
      if (Number(prod.stock_qty || 0) < qty) {
        notify(`Estoque insuficiente! Saldo atual de ${prod.name}: ${prod.stock_qty} un.`);
        return;
      }
      if (unitVal <= 0) {
        notify('Informe o preço unitário válido.');
        return;
      }
    } else {
      if (unitVal <= 0) {
        notify('Informe o valor da movimentação.');
        return;
      }
    }

    setCashActionLoading(true);
    try {
      const srv = cashEntryType === 'service' ? services.find((s) => s.id === cashSelectedServiceId) : null;
      const prod = cashEntryType === 'product' ? products.find((p) => p.id === cashSelectedProductId) : null;
      const finalQty = cashEntryType === 'product' ? qty : 1;
      const totalAmount = Number((unitVal * finalQty).toFixed(2));

      let commPct = 0;
      if (cashEntryType === 'service') {
        commPct = Number(sessionBarber?.commission_percent || 0);
      } else if (cashEntryType === 'product') {
        commPct = Number(sessionBarber?.product_commission_percent ?? 0);
      }
      const commAmount = Number(((totalAmount * commPct) / 100).toFixed(2));

      const description =
        cashEntryType === 'service'
          ? cashEntryDesc.trim() || srv?.name || 'Serviço Avulso'
          : cashEntryType === 'product'
            ? prod?.name || 'Produto'
            : cashEntryDesc.trim() || (cashEntryType === 'suprimento' ? 'Suprimento de troco' : 'Sangria / Retirada');

      const finalPayment =
        cashEntryType === 'suprimento' || cashEntryType === 'sangria' ? 'cash' : cashPaymentMethod;

      const { error } = await supabase.from('cash_movements').insert({
        tenant_id: tenant.id,
        session_id: activeCashSession.id,
        barber_id: activeCashSession.barber_id,
        entry_type: cashEntryType,
        payment_method: finalPayment,
        service_id: srv?.id || null,
        product_id: prod?.id || null,
        description,
        quantity: finalQty,
        unit_price: unitVal,
        amount: totalAmount,
        commission_percent: commPct,
        commission_amount: commAmount,
        client_name: cashEntryClient.trim() || null,
        created_by: authUser?.id || null,
      });

      if (error) {
        notify('Erro ao registrar lançamento: ' + error.message);
        return;
      }

      // Se for produto do estoque: baixa estoque e lança em product_sales
      if (cashEntryType === 'product' && prod) {
        await supabase
          .from('products')
          .update({ stock_qty: Math.max(0, Number(prod.stock_qty || 0) - finalQty) })
          .eq('id', prod.id);

        const { error: saleErr } = await supabase.from('product_sales').insert({
          tenant_id: tenant.id,
          product_id: prod.id,
          product_name: prod.name,
          quantity: finalQty,
          unit_price: unitVal,
          total_amount: totalAmount,
          sold_at: todayStr,
          cash_session_id: activeCashSession.id,
          barber_id: activeCashSession.barber_id,
          payment_method: finalPayment,
        });

        // Fallback caso a tabela product_sales ainda não possua as colunas extras
        if (saleErr) {
          await supabase.from('product_sales').insert({
            tenant_id: tenant.id,
            product_id: prod.id,
            product_name: prod.name,
            quantity: finalQty,
            unit_price: unitVal,
            total_amount: totalAmount,
            sold_at: todayStr,
          });
        }
      }

      setCashSelectedServiceId('');
      setCashSelectedProductId('');
      setCashEntryQty('1');
      setCashEntryUnitPrice('');
      setCashEntryDesc('');
      setCashEntryClient('');
      notify(
        cashEntryType === 'product'
          ? `Venda registrada e estoque atualizado (+R$ ${totalAmount.toFixed(2)})!`
          : `Lançamento registrado na sessão!`
      );
      onRefresh();
    } finally {
      setCashActionLoading(false);
    }
  };

  const handlePullAppointmentIntoActiveSession = async (apt) => {
    if (!activeCashSession || activeCashSession.status !== 'open') {
      notify('Abra uma sessão de caixa primeiro.');
      return;
    }
    setCashActionLoading(true);
    try {
      if (apt.status !== 'completed') {
        const { error: updErr } = await supabase
          .from('appointments')
          .update({
            status: 'completed',
            barber_id: apt.barber_id || activeCashSession.barber_id,
          })
          .eq('id', apt.id);

        if (updErr) {
          notify('Erro ao concluir agendamento: ' + updErr.message);
          return;
        }
      }

      const res = await postAppointmentToCashSession(apt, activeCashSession);
      if (res.ok) {
        notify(
          res.alreadyPosted
            ? 'Este agendamento já foi lançado no caixa.'
            : `Agendamento de ${apt.client_name} lançado no caixa!`
        );
        onRefresh();
      } else {
        notify('Erro ao lançar no caixa: ' + (res.message || 'Verifique a sessão aberta.'));
      }
    } finally {
      setCashActionLoading(false);
    }
  };

  const handleDeleteCashMovement = async (mov) => {
    if (!window.confirm(`Estornar "${mov.description}" (R$ ${Number(mov.amount || 0).toFixed(2)})?`)) return;
    setCashActionLoading(true);
    try {
      const { error } = await supabase.from('cash_movements').delete().eq('id', mov.id);
      if (error) {
        notify('Erro ao estornar lançamento: ' + error.message);
        return;
      }

      // Se era um produto avulso do PDV (não vindo da agenda), devolve estoque e remove apenas 1 venda
      if (mov.entry_type === 'product' && mov.product_id && !mov.appointment_id) {
        const prod = products.find((p) => p.id === mov.product_id);
        if (prod) {
          await supabase
            .from('products')
            .update({ stock_qty: Number(prod.stock_qty || 0) + Number(mov.quantity || 1) })
            .eq('id', prod.id);
        }

        const { data: saleRow } = await supabase
          .from('product_sales')
          .select('id')
          .eq('tenant_id', tenant.id)
          .eq('product_id', mov.product_id)
          .eq('quantity', mov.quantity || 1)
          .order('sold_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (saleRow?.id) {
          await supabase.from('product_sales').delete().eq('id', saleRow.id);
        }
      }

      // Se o movimento estornado veio da Agenda, libera o agendamento para poder ser relançado
      if (mov.appointment_id) {
        await supabase
          .from('appointments')
          .update({ cash_session_id: null })
          .eq('id', mov.appointment_id);
      }

      notify(
        mov.entry_type === 'product' && !mov.appointment_id
          ? 'Lançamento estornado e item devolvido ao estoque!'
          : 'Lançamento estornado com sucesso!'
      );
      onRefresh();
    } finally {
      setCashActionLoading(false);
    }
  };

  const handleOpenCloseSessionModal = (session) => {
    const summary = computeSessionSummary(session);
    setClosingSession(session);
    setClosingCountedCash(summary.expectedCash.toFixed(2));
    setClosingNotes(session.notes || '');
  };

  const handleConfirmCloseSession = async (e) => {
    e.preventDefault();
    if (!closingSession) return;
    setCashActionLoading(true);
    try {
      const summary = computeSessionSummary(closingSession);
      const counted = Math.max(0, parseSafeMoney(closingCountedCash, 0));
      const diff = Number((counted - summary.expectedCash).toFixed(2));

      const { error } = await supabase
        .from('cash_sessions')
        .update({
          status: 'closed',
          closed_at: new Date().toISOString(),
          closed_by: authUser?.id || null,
          expected_cash: Number(summary.expectedCash.toFixed(2)),
          counted_cash: counted,
          cash_difference: diff,
          total_services: Number(summary.totalServices.toFixed(2)),
          total_products: Number(summary.totalProducts.toFixed(2)),
          total_pix: Number(summary.totalPix.toFixed(2)),
          total_card: Number(summary.totalCard.toFixed(2)),
          total_cash: Number(summary.totalCash.toFixed(2)),
          total_suprimentos: Number(summary.totalSuprimentos.toFixed(2)),
          total_sangrias: Number(summary.totalSangrias.toFixed(2)),
          barber_commission_total: Number(summary.barberCommissionTotal.toFixed(2)),
          notes: closingNotes.trim() || null,
        })
        .eq('id', closingSession.id);

      if (error) {
        notify('Erro ao fechar sessão: ' + error.message);
        return;
      }

      setClosingSession(null);
      setClosingCountedCash('');
      setClosingNotes('');
      notify('Sessão de caixa fechada e conferida com sucesso!');
      onRefresh();
    } finally {
      setCashActionLoading(false);
    }
  };

  const handleReopenCashSession = async (session) => {
    if (!isManager) return;
    const hasOpen = cashSessions.some(
      (cs) => cs.barber_id === session.barber_id && cs.status === 'open' && cs.id !== session.id
    );
    if (hasOpen) {
      notify('Este barbeiro já possui outra sessão aberta no momento.');
      return;
    }
    setCashActionLoading(true);
    try {
      const { error } = await supabase
        .from('cash_sessions')
        .update({
          status: 'open',
          closed_at: null,
          closed_by: null,
        })
        .eq('id', session.id);

      if (error) {
        notify('Erro ao reabrir sessão: ' + error.message);
        return;
      }
      setSelectedSessionId(session.id);
      notify('Sessão reaberta para novos lançamentos!');
      onRefresh();
    } finally {
      setCashActionLoading(false);
    }
  };

  const handleExportSessionPdf = (session) => {
    const summary = computeSessionSummary(session);
    const brb = barbers.find((b) => b.id === session.barber_id);
    const fmtBRL = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const fmtDT = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR') : 'Em aberto');
    const counted = session.status === 'closed' ? Number(session.counted_cash ?? summary.expectedCash) : summary.expectedCash;
    const diff = session.status === 'closed' ? Number(session.cash_difference ?? 0) : 0;

    const rowsHtml = summary.movements
      .map(
        (m) => `
        <tr>
          <td>${new Date(m.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</td>
          <td>${m.entry_type === 'service' ? 'Serviço' : m.entry_type === 'product' ? 'Produto' : m.entry_type === 'suprimento' ? 'Suprimento' : 'Sangria'}</td>
          <td><strong>${m.description}</strong>${m.client_name ? ` — ${m.client_name}` : ''}</td>
          <td>${getCashPaymentLabel(m.payment_method)}</td>
          <td style="text-align:right">${m.quantity}</td>
          <td style="text-align:right"><strong>${m.entry_type === 'sangria' ? '-' : ''}${fmtBRL(m.amount)}</strong></td>
          <td style="text-align:right">${fmtBRL(m.commission_amount)}</td>
        </tr>`
      )
      .join('');

    const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8" />
      <title>Comprovante de Caixa — ${tenant.name}</title>
      <style>
        body { font-family: Arial, sans-serif; padding: 24px; color: #111; }
        h1 { margin: 0 0 4px; font-size: 20px; }
        p.sub { margin: 0 0 16px; color: #555; font-size: 13px; }
        .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 14px 0; }
        .card { border: 1px solid #ddd; border-radius: 8px; padding: 10px; }
        .card small { display: block; color: #666; font-size: 11px; }
        .card strong { font-size: 15px; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 14px; }
        th, td { border: 1px solid #ddd; padding: 7px 8px; text-align: left; }
        th { background: #f4f4f5; }
      </style></head><body>
      <h1>${tenant.name} — Fechamento de Sessão de Caixa</h1>
      <p class="sub">Barbeiro: <strong>${brb?.name || '—'}</strong> • Turno: <strong>${getCashShiftLabel(session.shift_label)}</strong> • Status: <strong>${session.status === 'open' ? 'Aberta' : 'Fechada'}</strong><br/>Abertura: ${fmtDT(session.opened_at)} • Fechamento: ${fmtDT(session.closed_at)}</p>
      <div class="grid">
        <div class="card"><small>Fundo de Troco</small><strong>${fmtBRL(summary.openingAmount)}</strong></div>
        <div class="card"><small>Serviços + Produtos</small><strong>${fmtBRL(summary.totalSales)}</strong></div>
        <div class="card"><small>Pix / Cartão / Dinheiro</small><strong>${fmtBRL(summary.totalPix)} / ${fmtBRL(summary.totalCard)} / ${fmtBRL(summary.totalCash)}</strong></div>
        <div class="card"><small>Suprimentos / Sangrias</small><strong>+${fmtBRL(summary.totalSuprimentos)} / -${fmtBRL(summary.totalSangrias)}</strong></div>
        <div class="card"><small>Dinheiro Esperado Gaveta</small><strong>${fmtBRL(summary.expectedCash)}</strong></div>
        <div class="card"><small>Dinheiro Contado</small><strong>${fmtBRL(counted)}</strong></div>
        <div class="card"><small>Diferença</small><strong>${diff === 0 ? 'Batido (R$ 0,00)' : (diff > 0 ? '+' : '') + fmtBRL(diff)}</strong></div>
        <div class="card"><small>Comissão Barbeiro</small><strong>${fmtBRL(summary.barberCommissionTotal)}</strong></div>
      </div>
      ${session.notes ? `<p><strong>Observações:</strong> ${session.notes}</p>` : ''}
      <table>
        <thead><tr><th>Hora</th><th>Tipo</th><th>Descrição</th><th>Pagamento</th><th>Qtd</th><th>Valor</th><th>Comissão</th></tr></thead>
        <tbody>${rowsHtml || '<tr><td colspan="7" style="text-align:center">Sem lançamentos</td></tr>'}</tbody>
      </table>
      <script>window.onload = () => window.print();</script>
      </body></html>`;

    const win = window.open('', '_blank', 'width=1050,height=760');
    if (win) {
      win.document.write(html);
      win.document.close();
    } else {
      notify('Libere pop-ups no navegador para imprimir/exportar o comprovante.');
    }
  };

  const handleAddExpense = async (e) => {
    e.preventDefault();
    const parsedAmount = parseSafeMoney(expAmount, NaN);
    if (!expDesc.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      notify('Informe uma descrição e um valor válido para a despesa.');
      return;
    }
    await supabase.from('expenses').insert({
      tenant_id: tenant.id,
      description: expDesc.trim(),
      category: expCategory,
      amount: parsedAmount,
      date: `${selectedMonth}-15`,
    });
    setExpDesc('');
    setExpAmount('');
    notify('Despesa registrada no mês!');
    onRefresh();
  };

  const handleDeleteExpense = async (id) => {
    await supabase.from('expenses').delete().eq('id', id);
    notify('Despesa excluída.');
    onRefresh();
  };

  const handleAddProduct = async (e) => {
    e.preventDefault();
    const parsedSalePrice = parseSafeMoney(prodPrice, NaN);
    const parsedCostPrice = Math.max(0, parseSafeMoney(prodCost, 0));
    const parsedQty = Math.max(0, parseInt(prodQty, 10) || 0);
    if (!prodName.trim() || !Number.isFinite(parsedSalePrice) || parsedSalePrice < 0) {
      notify('Informe um nome e um preço de venda válido para o produto.');
      return;
    }
    await supabase.from('products').insert({
      tenant_id: tenant.id,
      name: prodName.trim(),
      category: prodCategory,
      cost_price: parsedCostPrice,
      sale_price: parsedSalePrice,
      stock_qty: parsedQty,
      min_stock: 3,
      active: true,
    });
    setProdName('');
    setProdCost('');
    setProdPrice('');
    setProdQty('');
    notify('Produto cadastrado no estoque!');
    onRefresh();
  };

  const handleAdjustStock = async (prod, delta) => {
    const nextQty = Math.max(0, prod.stock_qty + delta);
    await supabase.from('products').update({ stock_qty: nextQty }).eq('id', prod.id);
    onRefresh();
  };

  const handleSellProduct = async (prod) => {
    if (prod.stock_qty <= 0) {
      notify('Produto sem saldo em estoque.');
      return;
    }
    await Promise.all([
      supabase.from('products').update({ stock_qty: prod.stock_qty - 1 }).eq('id', prod.id),
      supabase.from('product_sales').insert({
        tenant_id: tenant.id,
        product_id: prod.id,
        product_name: prod.name,
        quantity: 1,
        unit_price: prod.sale_price,
        total_amount: prod.sale_price,
        sold_at: todayStr,
      }),
    ]);
    notify(`Venda registrada: ${prod.name} (+R$ ${Number(prod.sale_price).toFixed(2)})`);
    onRefresh();
  };

  const handleDeleteProduct = async (id) => {
    await supabase.from('products').update({ active: false }).eq('id', id);
    notify('Produto removido.');
    onRefresh();
  };

  const getLocalDateStr = (isoStr) => {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return String(isoStr).slice(0, 10);
    return getLocalDateString(d);
  };

  const todayAppointments = scopedAppointments.filter(
    (a) => a.date === todayStr && a.status !== 'cancelled' && a.status !== 'no_show'
  );
  const monthCompletedApts = appointments.filter(
    (a) => a.status === 'completed' && a.date?.startsWith(selectedMonth)
  );
  const monthScheduledApts = appointments.filter(
    (a) => a.status === 'scheduled' && a.date?.startsWith(selectedMonth)
  );
  const monthSales = productSales.filter((s) => s.sold_at?.startsWith(selectedMonth));
  const monthExpenses = expenses.filter((e) => e.date?.startsWith(selectedMonth));

  // Lançamentos avulsos do Caixa (PDV) no mês — exclui serviços já vindos da Agenda (appointment_id)
  const monthPdvServices = cashMovements.filter(
    (m) =>
      m.entry_type === 'service' &&
      !m.appointment_id &&
      getLocalDateStr(m.created_at).startsWith(selectedMonth)
  );
  const monthPdvProducts = cashMovements.filter(
    (m) =>
      m.entry_type === 'product' &&
      getLocalDateStr(m.created_at).startsWith(selectedMonth)
  );

  const aptsServicesRevenue = monthCompletedApts.reduce((acc, a) => acc + getAppointmentServiceAmount(a), 0);
  const pdvServicesRevenue = monthPdvServices.reduce((acc, m) => acc + Number(m.amount || 0), 0);
  const servicesRevenue = aptsServicesRevenue + pdvServicesRevenue;

  const projectedRevenue = monthScheduledApts.reduce((acc, a) => acc + Number(a.price_snapshot || 0), 0);
  const productsRevenue = monthSales.reduce((acc, s) => acc + Number(s.total_amount || 0), 0);
  const grossRevenue = servicesRevenue + productsRevenue;

  // Detalhamento do faturamento do mês por forma de pagamento (Agenda + PDV Serviços + Produtos com forma registrada)
  const normalizePaymentMethod = (method) => {
    const m = String(method || '').toLowerCase().trim();
    if (m.includes('pix')) return 'pix';
    if (
      m.includes('card') ||
      m.includes('cartao') ||
      m.includes('cartão') ||
      m.includes('credit') ||
      m.includes('credito') ||
      m.includes('crédito') ||
      m.includes('debit') ||
      m.includes('debito') ||
      m.includes('débito')
    ) {
      return 'credit_card';
    }
    if (
      m.includes('cash') ||
      m.includes('dinheiro') ||
      m.includes('especie') ||
      m.includes('espécie')
    ) {
      return 'cash';
    }
    return 'other';
  };

  const monthSalesWithPayment = monthSales.filter((s) => Boolean(s.payment_method));
  const monthSalesWithoutPayment = monthSales.filter((s) => !s.payment_method);
  const untrackedProductsRevenue = monthSalesWithoutPayment.reduce(
    (acc, s) => acc + Number(s.total_amount || 0),
    0
  );

  const paymentEntries = [
    ...monthCompletedApts.map((a) => ({
      payment_method: a.payment_method,
      amount: getAppointmentServiceAmount(a),
    })),
    ...monthPdvServices.map((m) => ({
      payment_method: m.payment_method,
      amount: Number(m.amount || 0),
    })),
    ...monthSalesWithPayment.map((s) => ({
      payment_method: s.payment_method,
      amount: Number(s.total_amount || 0),
    })),
  ];

  const paymentTrackedTotal = paymentEntries.reduce((acc, item) => acc + item.amount, 0);

  const paymentBreakdown = paymentEntries.reduce(
    (acc, item) => {
      const key = normalizePaymentMethod(item.payment_method);
      acc[key].total += item.amount;
      acc[key].count += 1;
      return acc;
    },
    {
      pix: { total: 0, count: 0 },
      credit_card: { total: 0, count: 0 },
      cash: { total: 0, count: 0 },
      other: { total: 0, count: 0 },
    }
  );

  const getPaymentPercent = (value) =>
    paymentTrackedTotal > 0 ? Math.round((value / paymentTrackedTotal) * 100) : 0;

  const paymentCards = [
    {
      key: 'pix',
      label: 'Pix',
      icon: QrCode,
      total: paymentBreakdown.pix.total,
      count: paymentBreakdown.pix.count,
      percent: getPaymentPercent(paymentBreakdown.pix.total),
      border: 'border-emerald-500/30',
      iconBg: 'bg-emerald-500/15 text-emerald-400',
      text: 'text-emerald-400',
      bar: 'bg-emerald-500',
      badge: 'bg-emerald-500/15 text-emerald-300',
    },
    {
      key: 'credit_card',
      label: 'Cartão (Créd. / Déb.)',
      icon: CreditCard,
      total: paymentBreakdown.credit_card.total,
      count: paymentBreakdown.credit_card.count,
      percent: getPaymentPercent(paymentBreakdown.credit_card.total),
      border: 'border-sky-500/30',
      iconBg: 'bg-sky-500/15 text-sky-400',
      text: 'text-sky-400',
      bar: 'bg-sky-500',
      badge: 'bg-sky-500/15 text-sky-300',
    },
    {
      key: 'cash',
      label: 'Dinheiro',
      icon: Banknote,
      total: paymentBreakdown.cash.total,
      count: paymentBreakdown.cash.count,
      percent: getPaymentPercent(paymentBreakdown.cash.total),
      border: 'border-amber-500/30',
      iconBg: 'bg-amber-500/15 text-amber-400',
      text: 'text-amber-400',
      bar: 'bg-amber-500',
      badge: 'bg-amber-500/15 text-amber-300',
    },
  ];

  // Comissões por Barbeiro (Agenda Serviços + Agenda Produtos + Serviços avulsos PDV + Produtos PDV)
  const barberCommissions = barbers.map((b) => {
    const bApts = monthCompletedApts.filter((a) => a.barber_id === b.id);
    const bPdvServices = monthPdvServices.filter((m) => m.barber_id === b.id);
    const bPdvProducts = monthPdvProducts.filter((m) => m.barber_id === b.id);

    const aptsServicesGenerated = bApts.reduce(
      (acc, a) => acc + getAppointmentServiceAmount(a),
      0
    );
    const aptsProductsGenerated = bApts.reduce(
      (acc, a) => acc + getAppointmentProductsTotal(a),
      0
    );
    const pdvServicesGenerated = bPdvServices.reduce((acc, m) => acc + Number(m.amount || 0), 0);
    const pdvProductsGenerated = bPdvProducts.reduce((acc, m) => acc + Number(m.amount || 0), 0);

    const totalGenerated =
      aptsServicesGenerated +
      aptsProductsGenerated +
      pdvServicesGenerated +
      pdvProductsGenerated;

    const serviceRate = Number(b.commission_percent || 0) / 100;
    const productRate = Number(b.product_commission_percent ?? 0) / 100;

    const aptsServiceCommission = aptsServicesGenerated * serviceRate;
    const aptsProductCommission = aptsProductsGenerated * productRate;

    const pdvServicesCommission = bPdvServices.reduce(
      (acc, m) =>
        acc +
        (m.commission_amount != null
          ? Number(m.commission_amount)
          : Number(m.amount || 0) * serviceRate),
      0
    );
    const pdvProductsCommission = bPdvProducts.reduce(
      (acc, m) =>
        acc +
        (m.commission_amount != null
          ? Number(m.commission_amount)
          : Number(m.amount || 0) * productRate),
      0
    );

    const commissionDue =
      aptsServiceCommission +
      aptsProductCommission +
      pdvServicesCommission +
      pdvProductsCommission;

    const aptsProductsCount = bApts.reduce(
      (acc, a) => acc + (Array.isArray(a.selected_products) ? a.selected_products.length : 0),
      0
    );

    return {
      ...b,
      count: bApts.length + bPdvServices.length,
      productSalesCount: bPdvProducts.length + aptsProductsCount,
      totalGenerated,
      commissionDue,
    };
  });

  const totalCommissions = barberCommissions.reduce((acc, b) => acc + b.commissionDue, 0);
  const totalExpenses = monthExpenses.reduce((acc, e) => acc + Number(e.amount || 0), 0);
  const netProfit = grossRevenue - totalCommissions - totalExpenses;

  const lowStockCount = products.filter((p) => p.stock_qty <= p.min_stock).length;
  const totalStockItems = products.reduce((acc, p) => acc + Number(p.stock_qty || 0), 0);
  const totalStockValue = products.reduce((acc, p) => acc + Number(p.stock_qty || 0) * Number(p.sale_price || 0), 0);

  const maxChartVal = Math.max(grossRevenue, totalCommissions, totalExpenses, Math.abs(netProfit), 1);

  // ============================================================================
  // FLUXO DE CAIXA MENSAL POR BARBEIRO (SESSÕES + MOVIMENTAÇÕES DO MÊS)
  // ============================================================================
  const monthCashSessions = cashSessions.filter((cs) =>
    getLocalDateStr(cs.opened_at).startsWith(selectedMonth)
  );
  const monthCashMovements = cashMovements.filter((m) =>
    getLocalDateStr(m.created_at).startsWith(selectedMonth)
  );

  const monthlyBarberCashFlow = barbers
    .map((b) => {
      const bSessions = monthCashSessions.filter((cs) => cs.barber_id === b.id);
      const bMovs = monthCashMovements.filter((m) => m.barber_id === b.id);

      const totalServices = bMovs
        .filter((m) => m.entry_type === 'service')
        .reduce((acc, m) => acc + Number(m.amount || 0), 0);
      const totalProducts = bMovs
        .filter((m) => m.entry_type === 'product')
        .reduce((acc, m) => acc + Number(m.amount || 0), 0);
      const totalSales = totalServices + totalProducts;

      const salesMovs = bMovs.filter(
        (m) => m.entry_type === 'service' || m.entry_type === 'product'
      );
      const totalPix = salesMovs
        .filter((m) => m.payment_method === 'pix')
        .reduce((acc, m) => acc + Number(m.amount || 0), 0);
      const totalCard = salesMovs
        .filter(
          (m) => m.payment_method === 'credit_card' || m.payment_method === 'debit_card'
        )
        .reduce((acc, m) => acc + Number(m.amount || 0), 0);
      const totalCash = salesMovs
        .filter((m) => m.payment_method === 'cash')
        .reduce((acc, m) => acc + Number(m.amount || 0), 0);

      const totalSuprimentos = bMovs
        .filter((m) => m.entry_type === 'suprimento')
        .reduce((acc, m) => acc + Number(m.amount || 0), 0);
      const totalSangrias = bMovs
        .filter((m) => m.entry_type === 'sangria')
        .reduce((acc, m) => acc + Number(m.amount || 0), 0);

      const openingAmount = bSessions.reduce(
        (acc, cs) => acc + Number(cs.opening_amount || 0),
        0
      );
      const expectedCash = bSessions.reduce(
        (acc, cs) => acc + computeSessionSummary(cs).expectedCash,
        0
      );
      const closedSessions = bSessions.filter((cs) => cs.status === 'closed');
      const openSessionsCount = bSessions.filter((cs) => cs.status === 'open').length;

      const countedCash = closedSessions.reduce(
        (acc, cs) => acc + Number(cs.counted_cash ?? 0),
        0
      );
      const cashDifference = closedSessions.reduce(
        (acc, cs) => acc + Number(cs.cash_difference ?? 0),
        0
      );

      const barberCommission = bMovs.reduce(
        (acc, m) => acc + Number(m.commission_amount || 0),
        0
      );
      const houseNet = totalSales - barberCommission;
      const netCashFlow = totalSales + totalSuprimentos - totalSangrias;

      return {
        id: b.id,
        name: b.name,
        role_title: b.role_title || 'Barbeiro',
        commission_percent: Number(b.commission_percent || 0),
        product_commission_percent: Number(b.product_commission_percent ?? 0),
        sessionsCount: bSessions.length,
        closedSessionsCount: closedSessions.length,
        openSessionsCount,
        movementsCount: bMovs.length,
        openingAmount,
        totalServices,
        totalProducts,
        totalSales,
        totalPix,
        totalCard,
        totalCash,
        totalSuprimentos,
        totalSangrias,
        expectedCash,
        countedCash,
        cashDifference,
        barberCommission,
        houseNet,
        netCashFlow,
      };
    })
    .sort((a, b) => b.totalSales - a.totalSales);

  const monthlyCashFlowTotals = monthlyBarberCashFlow.reduce(
    (acc, item) => ({
      sessionsCount: acc.sessionsCount + item.sessionsCount,
      closedSessionsCount: acc.closedSessionsCount + item.closedSessionsCount,
      openSessionsCount: acc.openSessionsCount + item.openSessionsCount,
      movementsCount: acc.movementsCount + item.movementsCount,
      openingAmount: acc.openingAmount + item.openingAmount,
      totalServices: acc.totalServices + item.totalServices,
      totalProducts: acc.totalProducts + item.totalProducts,
      totalSales: acc.totalSales + item.totalSales,
      totalPix: acc.totalPix + item.totalPix,
      totalCard: acc.totalCard + item.totalCard,
      totalCash: acc.totalCash + item.totalCash,
      totalSuprimentos: acc.totalSuprimentos + item.totalSuprimentos,
      totalSangrias: acc.totalSangrias + item.totalSangrias,
      expectedCash: acc.expectedCash + item.expectedCash,
      countedCash: acc.countedCash + item.countedCash,
      cashDifference: acc.cashDifference + item.cashDifference,
      barberCommission: acc.barberCommission + item.barberCommission,
      houseNet: acc.houseNet + item.houseNet,
      netCashFlow: acc.netCashFlow + item.netCashFlow,
    }),
    {
      sessionsCount: 0,
      closedSessionsCount: 0,
      openSessionsCount: 0,
      movementsCount: 0,
      openingAmount: 0,
      totalServices: 0,
      totalProducts: 0,
      totalSales: 0,
      totalPix: 0,
      totalCard: 0,
      totalCash: 0,
      totalSuprimentos: 0,
      totalSangrias: 0,
      expectedCash: 0,
      countedCash: 0,
      cashDifference: 0,
      barberCommission: 0,
      houseNet: 0,
      netCashFlow: 0,
    }
  );

  // Indicadores percentuais para o Comparativo Financeiro
  const profitMarginPct = grossRevenue > 0 ? (netProfit / grossRevenue) * 100 : 0;
  const commissionsSharePct = grossRevenue > 0 ? (totalCommissions / grossRevenue) * 100 : 0;
  const expensesSharePct = grossRevenue > 0 ? (totalExpenses / grossRevenue) * 100 : 0;
  const netSharePct = grossRevenue > 0 ? Math.max(0, (netProfit / grossRevenue) * 100) : 0;
  const servicesSharePct = grossRevenue > 0 ? (servicesRevenue / grossRevenue) * 100 : 0;
  const productsSharePct = grossRevenue > 0 ? (productsRevenue / grossRevenue) * 100 : 0;
  const maxBarberCashSales = Math.max(
    ...monthlyBarberCashFlow.map((b) => b.totalSales),
    1
  );

  // Exportação dedicada do Fluxo de Caixa Mensal por Barbeiro (PDF / Impressão)
  const handleExportMonthlyCashFlowPdf = () => {
    const escapeHtml = (str) =>
      String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const formatBRL = (val) =>
      Number(val || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

    const formatMonthLabel = (ym) => {
      if (!ym || !ym.includes('-')) return ym || '';
      const [year, month] = ym.split('-').map(Number);
      const months = [
        'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
        'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
      ];
      return `${months[(month || 1) - 1] || month} de ${year}`;
    };

    const monthLabel = formatMonthLabel(selectedMonth);
    const generatedAt = new Date().toLocaleString('pt-BR');

    const barberRowsHtml =
      monthlyBarberCashFlow.length > 0
        ? monthlyBarberCashFlow
            .map(
              (b) => `
          <tr>
            <td>
              <strong>${escapeHtml(b.name)}</strong>
              <div class="sub">${escapeHtml(b.role_title)} • ${b.commission_percent}% serv / ${b.product_commission_percent}% prod</div>
            </td>
            <td class="num">${b.sessionsCount} (${b.movementsCount} lanç.)</td>
            <td class="num">${formatBRL(b.totalServices)}</td>
            <td class="num">${formatBRL(b.totalProducts)}</td>
            <td class="num"><strong>${formatBRL(b.totalSales)}</strong></td>
            <td class="num">${formatBRL(b.totalPix)}</td>
            <td class="num">${formatBRL(b.totalCard)}</td>
            <td class="num">${formatBRL(b.totalCash)}</td>
            <td class="num">+${formatBRL(b.totalSuprimentos)} / -${formatBRL(b.totalSangrias)}</td>
            <td class="num">${formatBRL(b.barberCommission)}</td>
            <td class="num pos"><strong>${formatBRL(b.houseNet)}</strong></td>
            <td class="num ${b.cashDifference < 0 ? 'neg' : b.cashDifference > 0 ? 'pos' : ''}">
              ${b.closedSessionsCount === 0 ? '—' : b.cashDifference === 0 ? 'Batido' : (b.cashDifference > 0 ? '+' : '') + formatBRL(b.cashDifference)}
            </td>
          </tr>`
            )
            .join('')
        : `<tr><td colspan="12" class="empty">Nenhum barbeiro cadastrado para esta competência.</td></tr>`;

    const sessionsRowsHtml =
      monthCashSessions.length > 0
        ? monthCashSessions
            .map((sess) => {
              const brb = barbers.find((b) => b.id === sess.barber_id);
              const sum = computeSessionSummary(sess);
              const diff = sess.status === 'closed' ? Number(sess.cash_difference || 0) : 0;
              return `
          <tr>
            <td>${new Date(sess.opened_at).toLocaleDateString('pt-BR')}</td>
            <td><strong>${escapeHtml(brb?.name || 'Barbeiro')}</strong></td>
            <td>${escapeHtml(getCashShiftLabel(sess.shift_label))}</td>
            <td>${sess.status === 'open' ? 'Aberta' : 'Fechada'}</td>
            <td class="num">${formatBRL(sum.totalSales)}</td>
            <td class="num">${formatBRL(sum.totalPix)} / ${formatBRL(sum.totalCard)} / ${formatBRL(sum.totalCash)}</td>
            <td class="num">${formatBRL(sum.barberCommissionTotal)}</td>
            <td class="num ${diff < 0 ? 'neg' : diff > 0 ? 'pos' : ''}">
              ${sess.status === 'open' ? 'Em aberto' : diff === 0 ? 'Batido' : (diff > 0 ? '+' : '') + formatBRL(diff)}
            </td>
          </tr>`;
            })
            .join('')
        : `<tr><td colspan="8" class="empty">Nenhuma sessão de caixa aberta neste mês.</td></tr>`;

    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Fluxo de Caixa Mensal por Barbeiro - ${escapeHtml(tenant.name)} (${escapeHtml(selectedMonth)})</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; color: #18181b; background: #f4f4f5; margin: 0; padding: 18px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .toolbar { max-width: 1120px; margin: 0 auto 14px auto; display: flex; justify-content: space-between; align-items: center; background: #18181b; color: #fff; padding: 10px 16px; border-radius: 10px; }
    .btn { border: none; border-radius: 8px; padding: 8px 14px; font-size: 12px; font-weight: 700; cursor: pointer; }
    .btn-primary { background: #f59e0b; color: #09090b; }
    .btn-secondary { background: #27272a; color: #e4e4e7; margin-left: 6px; }
    .sheet { max-width: 1120px; margin: 0 auto; background: #fff; border-radius: 12px; padding: 24px 28px; box-shadow: 0 8px 30px rgba(0,0,0,0.08); }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #f59e0b; padding-bottom: 14px; margin-bottom: 18px; }
    .header h1 { margin: 0; font-size: 19px; text-transform: uppercase; }
    .header p { margin: 3px 0 0; font-size: 12px; color: #52525b; }
    .badge { display: inline-block; background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; font-weight: 800; font-size: 11px; padding: 3px 10px; border-radius: 999px; }
    .kpi-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; margin-bottom: 18px; }
    .kpi { border: 1px solid #e4e4e7; border-radius: 10px; padding: 11px; background: #fafafa; }
    .kpi .label { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #71717a; }
    .kpi .val { font-size: 16px; font-weight: 900; margin-top: 4px; }
    .kpi .hint { font-size: 10px; color: #71717a; margin-top: 2px; }
    .kpi.net { background: #ecfdf5; border-color: #a7f3d0; }
    .kpi.net .val { color: #047857; }
    h2 { font-size: 12.5px; text-transform: uppercase; letter-spacing: 0.4px; margin: 18px 0 8px; padding-left: 8px; border-left: 3px solid #f59e0b; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { border-bottom: 1px solid #e4e4e7; padding: 6px 7px; text-align: left; vertical-align: top; }
    thead th { background: #f4f4f5; font-size: 9.5px; text-transform: uppercase; color: #52525b; }
    tfoot td { background: #fafafa; border-top: 2px solid #d4d4d8; font-weight: 800; }
    .num { text-align: right; white-space: nowrap; }
    .sub { font-size: 9.5px; color: #71717a; margin-top: 1px; }
    .pos { color: #047857; }
    .neg { color: #be123c; font-weight: 700; }
    .empty { text-align: center; color: #71717a; font-style: italic; padding: 14px; }
    .footer { margin-top: 20px; padding-top: 10px; border-top: 1px solid #e4e4e7; font-size: 10px; color: #71717a; display: flex; justify-content: space-between; }
    @media print { body { background: #fff; padding: 0; } .toolbar { display: none !important; } .sheet { box-shadow: none; padding: 0; max-width: none; } }
  </style>
</head>
<body>
  <div class="toolbar">
    <span>Fluxo de Caixa Mensal por Barbeiro (${escapeHtml(monthLabel)})</span>
    <div>
      <button class="btn btn-primary" onclick="window.print()">Salvar em PDF / Imprimir</button>
      <button class="btn btn-secondary" onclick="window.close()">Fechar</button>
    </div>
  </div>
  <div class="sheet">
    <div class="header">
      <div>
        <h1>${escapeHtml(tenant.name)} — Fluxo de Caixa Mensal por Barbeiro</h1>
        <p>Consolidado de turnos, entradas por meio de pagamento, comissões e conferência de gaveta</p>
      </div>
      <div style="text-align:right;font-size:11px;color:#52525b;">
        <div class="badge">${escapeHtml(monthLabel)}</div>
        <div style="margin-top:4px;">Emitido em: ${escapeHtml(generatedAt)}</div>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi">
        <div class="label">Total Movimentado (Caixa)</div>
        <div class="val">${formatBRL(monthlyCashFlowTotals.totalSales)}</div>
        <div class="hint">${monthlyCashFlowTotals.sessionsCount} turno(s) • ${monthlyCashFlowTotals.movementsCount} lanç.</div>
      </div>
      <div class="kpi">
        <div class="label">Pix / Cartão / Dinheiro</div>
        <div class="val" style="font-size:13px;">${formatBRL(monthlyCashFlowTotals.totalPix)} / ${formatBRL(monthlyCashFlowTotals.totalCard)}</div>
        <div class="hint">Dinheiro: ${formatBRL(monthlyCashFlowTotals.totalCash)}</div>
      </div>
      <div class="kpi">
        <div class="label">Suprimentos / Sangrias</div>
        <div class="val" style="font-size:13px;">+${formatBRL(monthlyCashFlowTotals.totalSuprimentos)} / -${formatBRL(monthlyCashFlowTotals.totalSangrias)}</div>
        <div class="hint">Ajustes manuais de gaveta</div>
      </div>
      <div class="kpi">
        <div class="label">Comissões no Caixa</div>
        <div class="val">${formatBRL(monthlyCashFlowTotals.barberCommission)}</div>
        <div class="hint">Repasse acumulado aos barbeiros</div>
      </div>
      <div class="kpi net">
        <div class="label">Líquido Barbearia (Caixa)</div>
        <div class="val">${formatBRL(monthlyCashFlowTotals.houseNet)}</div>
        <div class="hint">Dif. gavetas: ${monthlyCashFlowTotals.cashDifference === 0 ? 'Batido (R$ 0,00)' : formatBRL(monthlyCashFlowTotals.cashDifference)}</div>
      </div>
    </div>

    <h2>Consolidado Mensal por Barbeiro</h2>
    <table>
      <thead>
        <tr>
          <th>Barbeiro</th>
          <th class="num">Turnos</th>
          <th class="num">Serviços</th>
          <th class="num">Produtos</th>
          <th class="num">Total Caixa</th>
          <th class="num">Pix</th>
          <th class="num">Cartão</th>
          <th class="num">Dinheiro</th>
          <th class="num">Supr. / Sangr.</th>
          <th class="num">Comissão</th>
          <th class="num">Líquido Casa</th>
          <th class="num">Dif. Gaveta</th>
        </tr>
      </thead>
      <tbody>${barberRowsHtml}</tbody>
      <tfoot>
        <tr>
          <td>TOTAL GERAL</td>
          <td class="num">${monthlyCashFlowTotals.sessionsCount}</td>
          <td class="num">${formatBRL(monthlyCashFlowTotals.totalServices)}</td>
          <td class="num">${formatBRL(monthlyCashFlowTotals.totalProducts)}</td>
          <td class="num">${formatBRL(monthlyCashFlowTotals.totalSales)}</td>
          <td class="num">${formatBRL(monthlyCashFlowTotals.totalPix)}</td>
          <td class="num">${formatBRL(monthlyCashFlowTotals.totalCard)}</td>
          <td class="num">${formatBRL(monthlyCashFlowTotals.totalCash)}</td>
          <td class="num">+${formatBRL(monthlyCashFlowTotals.totalSuprimentos)} / -${formatBRL(monthlyCashFlowTotals.totalSangrias)}</td>
          <td class="num">${formatBRL(monthlyCashFlowTotals.barberCommission)}</td>
          <td class="num pos">${formatBRL(monthlyCashFlowTotals.houseNet)}</td>
          <td class="num">${monthlyCashFlowTotals.cashDifference === 0 ? 'Batido' : formatBRL(monthlyCashFlowTotals.cashDifference)}</td>
        </tr>
      </tfoot>
    </table>

    <h2>Sessões / Turnos Registrados no Mês (${monthCashSessions.length})</h2>
    <table>
      <thead>
        <tr>
          <th>Data</th>
          <th>Barbeiro</th>
          <th>Turno</th>
          <th>Status</th>
          <th class="num">Faturado</th>
          <th class="num">Pix / Cartão / Dinheiro</th>
          <th class="num">Comissão</th>
          <th class="num">Conferência</th>
        </tr>
      </thead>
      <tbody>${sessionsRowsHtml}</tbody>
    </table>

    <div class="footer">
      <span>${escapeHtml(tenant.name)} • Fluxo de Caixa Mensal ${escapeHtml(selectedMonth)}</span>
      <span>Gerado em ${escapeHtml(generatedAt)}</span>
    </div>
  </div>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=1180,height=800');
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
      setTimeout(() => {
        try {
          win.focus();
          win.print();
        } catch (_) {}
      }, 350);
    } else {
      notify('Libere pop-ups no navegador para exportar o Fluxo de Caixa Mensal em PDF.');
    }
  };

  // Exportação Mensal em CSV (compatível com Excel PT-BR)
  const handleExportMonthlyCashFlowCsv = () => {
    const fmt = (v) => Number(v || 0).toFixed(2).replace('.', ',');
    const headers = [
      'Competência',
      'Barbeiro',
      'Turnos',
      'Lançamentos',
      'Serviços (R$)',
      'Produtos (R$)',
      'Total Caixa (R$)',
      'Pix (R$)',
      'Cartão (R$)',
      'Dinheiro (R$)',
      'Suprimentos (R$)',
      'Sangrias (R$)',
      'Comissão Barbeiro (R$)',
      'Líquido Barbearia (R$)',
      'Diferença Gaveta (R$)',
    ];

    const rows = monthlyBarberCashFlow.map((b) => [
      selectedMonth,
      `"${String(b.name || '').replace(/"/g, '""')}"`,
      b.sessionsCount,
      b.movementsCount,
      fmt(b.totalServices),
      fmt(b.totalProducts),
      fmt(b.totalSales),
      fmt(b.totalPix),
      fmt(b.totalCard),
      fmt(b.totalCash),
      fmt(b.totalSuprimentos),
      fmt(b.totalSangrias),
      fmt(b.barberCommission),
      fmt(b.houseNet),
      fmt(b.cashDifference),
    ]);

    rows.push([
      selectedMonth,
      '"TOTAL GERAL"',
      monthlyCashFlowTotals.sessionsCount,
      monthlyCashFlowTotals.movementsCount,
      fmt(monthlyCashFlowTotals.totalServices),
      fmt(monthlyCashFlowTotals.totalProducts),
      fmt(monthlyCashFlowTotals.totalSales),
      fmt(monthlyCashFlowTotals.totalPix),
      fmt(monthlyCashFlowTotals.totalCard),
      fmt(monthlyCashFlowTotals.totalCash),
      fmt(monthlyCashFlowTotals.totalSuprimentos),
      fmt(monthlyCashFlowTotals.totalSangrias),
      fmt(monthlyCashFlowTotals.barberCommission),
      fmt(monthlyCashFlowTotals.houseNet),
      fmt(monthlyCashFlowTotals.cashDifference),
    ]);

    const csvContent =
      '\uFEFF' + [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fluxo-caixa-mensal-${tenant.slug || 'barbearia'}-${selectedMonth}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify(`Planilha mensal (${selectedMonth}) exportada em CSV!`);
  };

  const handleExportMonthlyFinancePdf = () => {
    const escapeHtml = (str) =>
      String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const formatBRL = (val) =>
      Number(val || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

    const formatDateBR = (dateStr) => {
      if (!dateStr || typeof dateStr !== 'string') return '-';
      const parts = dateStr.slice(0, 10).split('-');
      if (parts.length !== 3) return dateStr;
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    };

    const formatMonthLabel = (ym) => {
      if (!ym || !ym.includes('-')) return ym || '';
      const [year, month] = ym.split('-').map(Number);
      const months = [
        'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
        'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
      ];
      return `${months[(month || 1) - 1] || month} de ${year}`;
    };

    const monthLabel = formatMonthLabel(selectedMonth);
    const generatedAt = new Date().toLocaleString('pt-BR');

    const combinedServiceEntries = [
      ...monthCompletedApts.map((a) => {
        const srv = services.find((s) => s.id === a.service_id);
        const barb = barbers.find((b) => b.id === a.barber_id);
        return {
          date: a.date || '',
          time: (a.time || '').slice(0, 5),
          client: a.client_name || '-',
          service: srv?.name ? `${srv.name} (Agenda)` : 'Atendimento (Agenda)',
          barber: barb?.name || '-',
          payment: a.payment_method ? getPaymentMethodInfo(a.payment_method).label : '-',
          amount: getAppointmentServiceAmount(a),
        };
      }),
      ...monthPdvServices.map((m) => {
        const barb = barbers.find((b) => b.id === m.barber_id);
        const dt = new Date(m.created_at);
        const timeStr = !Number.isNaN(dt.getTime())
          ? dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
          : '-';
        return {
          date: getLocalDateStr(m.created_at),
          time: timeStr,
          client: m.client_name || 'Avulso (PDV)',
          service: `${m.description || 'Serviço Avulso'} (PDV)`,
          barber: barb?.name || '-',
          payment: m.payment_method ? getPaymentMethodInfo(m.payment_method).label : '-',
          amount: Number(m.amount || 0),
        };
      }),
    ].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

    const paymentRowsHtml = [
      ...paymentCards.map(
        (item) => `
        <tr>
          <td><strong>${escapeHtml(item.label)}</strong></td>
          <td class="num">${item.count}</td>
          <td class="num">${item.percent}%</td>
          <td class="num"><strong>${formatBRL(item.total)}</strong></td>
        </tr>`
      ),
      ...(paymentBreakdown.other.count > 0
        ? [
            `
        <tr>
          <td>Outros / Não informado</td>
          <td class="num">${paymentBreakdown.other.count}</td>
          <td class="num">${getPaymentPercent(paymentBreakdown.other.total)}%</td>
          <td class="num"><strong>${formatBRL(paymentBreakdown.other.total)}</strong></td>
        </tr>`,
          ]
        : []),
    ].join('');

    const commissionRowsHtml =
      barberCommissions.length > 0
        ? barberCommissions
            .map(
              (b) => `
        <tr>
          <td><strong>${escapeHtml(b.name)}</strong>${b.role_title ? `<div class="sub">${escapeHtml(b.role_title)}</div>` : ''}</td>
          <td class="num">${b.count}</td>
          <td class="num">${formatBRL(b.totalGenerated)}</td>
          <td class="num">${Number(b.commission_percent || 0)}%</td>
          <td class="num"><strong>${formatBRL(b.commissionDue)}</strong></td>
        </tr>`
            )
            .join('')
        : `<tr><td colspan="5" class="empty">Nenhum barbeiro cadastrado.</td></tr>`;

    const cashFlowBarberRowsHtml =
      monthlyBarberCashFlow.length > 0
        ? monthlyBarberCashFlow
            .map(
              (b) => `
        <tr>
          <td><strong>${escapeHtml(b.name)}</strong><div class="sub">${b.sessionsCount} turno(s) • ${b.movementsCount} lanç.</div></td>
          <td class="num">${formatBRL(b.totalPix)}</td>
          <td class="num">${formatBRL(b.totalCard)}</td>
          <td class="num">${formatBRL(b.totalCash)}</td>
          <td class="num">+${formatBRL(b.totalSuprimentos)} / -${formatBRL(b.totalSangrias)}</td>
          <td class="num"><strong>${formatBRL(b.totalSales)}</strong></td>
          <td class="num">${formatBRL(b.barberCommission)}</td>
          <td class="num"><strong>${formatBRL(b.houseNet)}</strong></td>
        </tr>`
            )
            .join('')
        : `<tr><td colspan="8" class="empty">Nenhuma movimentação de caixa registrada neste mês.</td></tr>`;

    const expenseRowsHtml =
      monthExpenses.length > 0
        ? monthExpenses
            .map(
              (e) => `
        <tr>
          <td>${formatDateBR(e.date)}</td>
          <td>${escapeHtml(e.description)}</td>
          <td class="num neg">- ${formatBRL(e.amount)}</td>
        </tr>`
            )
            .join('')
        : `<tr><td colspan="3" class="empty">Nenhuma despesa operacional lançada nesta competência.</td></tr>`;

    const salesSectionHtml =
      monthSales.length > 0
        ? `
      <div class="section">
        <h2>Vendas de Produtos (${monthSales.length})</h2>
        <table>
          <thead>
            <tr>
              <th>Data</th>
              <th>Produto</th>
              <th class="num">Qtd</th>
              <th class="num">Valor Total</th>
            </tr>
          </thead>
          <tbody>
            ${monthSales
              .map(
                (s) => `
              <tr>
                <td>${formatDateBR(s.sold_at)}</td>
                <td>${escapeHtml(s.product_name || 'Produto')}</td>
                <td class="num">${Number(s.quantity || 1)}</td>
                <td class="num"><strong>${formatBRL(s.total_amount)}</strong></td>
              </tr>`
              )
              .join('')}
          </tbody>
          <tfoot>
            <tr>
              <td colspan="3"><strong>Total em Vendas de Produtos</strong></td>
              <td class="num"><strong>${formatBRL(productsRevenue)}</strong></td>
            </tr>
          </tfoot>
        </table>
      </div>`
        : '';

    const completedAptsRowsHtml =
      combinedServiceEntries.length > 0
        ? combinedServiceEntries
            .map(
              (item) => `
        <tr>
          <td>${formatDateBR(item.date)}</td>
          <td>${escapeHtml(item.time)}</td>
          <td>${escapeHtml(item.client)}</td>
          <td>${escapeHtml(item.service)}</td>
          <td>${escapeHtml(item.barber)}</td>
          <td>${escapeHtml(item.payment)}</td>
          <td class="num"><strong>${formatBRL(item.amount)}</strong></td>
        </tr>`
            )
            .join('')
        : `<tr><td colspan="7" class="empty">Nenhum atendimento ou serviço avulso registrado nesta competência.</td></tr>`;

    const reportHtml = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Fechamento Mensal - ${escapeHtml(tenant.name)} (${escapeHtml(selectedMonth)})</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #18181b;
      background: #f4f4f5;
      margin: 0;
      padding: 20px;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      max-width: 820px;
      margin: 0 auto 16px auto;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      background: #18181b;
      color: #fff;
      padding: 12px 16px;
      border-radius: 12px;
    }
    .toolbar span { font-size: 13px; color: #d4d4d8; }
    .toolbar-actions { display: flex; gap: 8px; }
    .btn {
      border: none;
      border-radius: 8px;
      padding: 9px 14px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .btn-primary { background: #f59e0b; color: #09090b; }
    .btn-secondary { background: #27272a; color: #e4e4e7; }
    .sheet {
      max-width: 820px;
      margin: 0 auto;
      background: #ffffff;
      border-radius: 14px;
      padding: 28px 32px;
      box-shadow: 0 8px 30px rgba(0,0,0,0.08);
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      border-bottom: 2px solid #f59e0b;
      padding-bottom: 16px;
      margin-bottom: 20px;
    }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand img {
      width: 52px;
      height: 52px;
      border-radius: 10px;
      object-fit: cover;
      border: 1px solid #e4e4e7;
    }
    .brand h1 { margin: 0; font-size: 20px; text-transform: uppercase; letter-spacing: -0.3px; }
    .brand p { margin: 3px 0 0 0; font-size: 12px; color: #52525b; }
    .meta { text-align: right; font-size: 11px; color: #52525b; line-height: 1.5; }
    .meta .badge {
      display: inline-block;
      background: #fef3c7;
      color: #92400e;
      border: 1px solid #fcd34d;
      font-weight: 800;
      font-size: 11px;
      padding: 3px 10px;
      border-radius: 999px;
      margin-bottom: 6px;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 14px;
    }
    .kpi {
      border: 1px solid #e4e4e7;
      border-radius: 10px;
      padding: 12px;
      background: #fafafa;
    }
    .kpi .label { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #71717a; }
    .kpi .val { font-size: 17px; font-weight: 900; margin-top: 4px; color: #18181b; }
    .kpi .hint { font-size: 10px; color: #71717a; margin-top: 3px; }
    .kpi.net-pos { background: #ecfdf5; border-color: #a7f3d0; }
    .kpi.net-pos .val { color: #047857; }
    .kpi.net-neg { background: #fff1f2; border-color: #fecdd3; }
    .kpi.net-neg .val { color: #be123c; }
    .note-bar {
      background: #f4f4f5;
      border: 1px solid #e4e4e7;
      border-radius: 8px;
      padding: 9px 12px;
      font-size: 11px;
      color: #3f3f46;
      margin-bottom: 20px;
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
    }
    .section { margin-top: 20px; break-inside: avoid; }
    .section.allow-break { break-inside: auto; }
    h2 {
      font-size: 13px;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      color: #18181b;
      margin: 0 0 8px 0;
      padding-left: 8px;
      border-left: 3px solid #f59e0b;
    }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    th, td { border-bottom: 1px solid #e4e4e7; padding: 7px 8px; text-align: left; vertical-align: top; }
    thead th {
      background: #f4f4f5;
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      color: #52525b;
      font-weight: 700;
    }
    tfoot td {
      background: #fafafa;
      border-top: 2px solid #d4d4d8;
      border-bottom: none;
      padding-top: 8px;
      padding-bottom: 8px;
    }
    .num { text-align: right; white-space: nowrap; }
    .neg { color: #be123c; font-weight: 700; }
    .sub { font-size: 10px; color: #71717a; margin-top: 1px; }
    .empty { text-align: center; color: #71717a; font-style: italic; padding: 14px; }
    .footer {
      margin-top: 24px;
      padding-top: 12px;
      border-top: 1px solid #e4e4e7;
      font-size: 10px;
      color: #71717a;
      display: flex;
      justify-content: space-between;
    }
    @media print {
      body { background: #fff; padding: 0; }
      .toolbar { display: none !important; }
      .sheet { box-shadow: none; border-radius: 0; padding: 0; max-width: none; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span>Pré-visualização do Fechamento Mensal (${escapeHtml(monthLabel)})</span>
    <div class="toolbar-actions">
      <button class="btn btn-primary" onclick="window.print()">Salvar em PDF / Imprimir</button>
      <button class="btn btn-secondary" onclick="window.close()">Fechar</button>
    </div>
  </div>

  <div class="sheet">
    <div class="header">
      <div class="brand">
        ${tenant.logo_url ? `<img src="${escapeHtml(tenant.logo_url)}" alt="${escapeHtml(tenant.name)}" />` : ''}
        <div>
          <h1>${escapeHtml(tenant.name)}</h1>
          <p>Relatório de Fechamento e Rendimento Mensal</p>
          ${tenant.owner_name || tenant.whatsapp ? `<p>${[tenant.owner_name ? `Resp.: ${escapeHtml(tenant.owner_name)}` : '', tenant.whatsapp ? `WhatsApp: ${escapeHtml(tenant.whatsapp)}` : ''].filter(Boolean).join(' • ')}</p>` : ''}
        </div>
      </div>
      <div class="meta">
        <div class="badge">${escapeHtml(monthLabel)}</div>
        <div>Competência: <strong>${escapeHtml(selectedMonth)}</strong></div>
        <div>Emitido em: ${escapeHtml(generatedAt)}</div>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi">
        <div class="label">Faturamento Bruto</div>
        <div class="val">${formatBRL(grossRevenue)}</div>
        <div class="hint">Serviços: ${formatBRL(servicesRevenue)} • Produtos: ${formatBRL(productsRevenue)}</div>
      </div>
      <div class="kpi">
        <div class="label">Comissões da Equipe</div>
        <div class="val">${formatBRL(totalCommissions)}</div>
        <div class="hint">${barberCommissions.length} profissional(is)</div>
      </div>
      <div class="kpi">
        <div class="label">Despesas Operacionais</div>
        <div class="val">${formatBRL(totalExpenses)}</div>
        <div class="hint">${monthExpenses.length} lançamento(s)</div>
      </div>
      <div class="kpi ${netProfit >= 0 ? 'net-pos' : 'net-neg'}">
        <div class="label">Rendimento Líquido</div>
        <div class="val">${formatBRL(netProfit)}</div>
        <div class="hint">${combinedServiceEntries.length} serviço(s) (${monthCompletedApts.length} agenda + ${monthPdvServices.length} PDV)</div>
      </div>
    </div>

    <div class="note-bar">
      <span>Agenda futura prevista no mês: <strong>${formatBRL(projectedRevenue)}</strong> (${monthScheduledApts.length} horário(s) aguardando conclusão)</span>
      <span>Margem líquida: <strong>${grossRevenue > 0 ? ((netProfit / grossRevenue) * 100).toFixed(1) : '0.0'}%</strong></span>
    </div>

    <div class="section">
      <h2>Faturamento por Forma de Pagamento (Agenda + Caixa PDV)</h2>
      <table>
        <thead>
          <tr>
            <th>Forma de Pagamento</th>
            <th class="num">Lançamentos</th>
            <th class="num">Participação</th>
            <th class="num">Total</th>
          </tr>
        </thead>
        <tbody>
          ${paymentRowsHtml}
        </tbody>
        <tfoot>
          <tr>
            <td><strong>Total com Forma Registrada</strong></td>
            <td class="num"><strong>${paymentEntries.length}</strong></td>
            <td class="num"><strong>100%</strong></td>
            <td class="num"><strong>${formatBRL(paymentTrackedTotal)}</strong></td>
          </tr>
        </tfoot>
      </table>
    </div>

    <div class="section">
      <h2>Comissões por Barbeiro</h2>
      <table>
        <thead>
          <tr>
            <th>Profissional</th>
            <th class="num">Cortes</th>
            <th class="num">Faturamento Gerado</th>
            <th class="num">Comissão (%)</th>
            <th class="num">Valor a Pagar</th>
          </tr>
        </thead>
        <tbody>
          ${commissionRowsHtml}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="4"><strong>Total de Comissões da Equipe</strong></td>
            <td class="num"><strong>${formatBRL(totalCommissions)}</strong></td>
          </tr>
        </tfoot>
      </table>
    </div>

    <div class="section">
      <h2>Fluxo de Caixa Mensal por Barbeiro (${monthlyCashFlowTotals.sessionsCount} turno(s))</h2>
      <table>
        <thead>
          <tr>
            <th>Profissional</th>
            <th class="num">Pix</th>
            <th class="num">Cartão</th>
            <th class="num">Dinheiro</th>
            <th class="num">Supr. / Sangr.</th>
            <th class="num">Total Caixa</th>
            <th class="num">Comissão</th>
            <th class="num">Líquido Casa</th>
          </tr>
        </thead>
        <tbody>
          ${cashFlowBarberRowsHtml}
        </tbody>
        <tfoot>
          <tr>
            <td><strong>Total Geral do Caixa</strong></td>
            <td class="num"><strong>${formatBRL(monthlyCashFlowTotals.totalPix)}</strong></td>
            <td class="num"><strong>${formatBRL(monthlyCashFlowTotals.totalCard)}</strong></td>
            <td class="num"><strong>${formatBRL(monthlyCashFlowTotals.totalCash)}</strong></td>
            <td class="num"><strong>+${formatBRL(monthlyCashFlowTotals.totalSuprimentos)} / -${formatBRL(monthlyCashFlowTotals.totalSangrias)}</strong></td>
            <td class="num"><strong>${formatBRL(monthlyCashFlowTotals.totalSales)}</strong></td>
            <td class="num"><strong>${formatBRL(monthlyCashFlowTotals.barberCommission)}</strong></td>
            <td class="num"><strong>${formatBRL(monthlyCashFlowTotals.houseNet)}</strong></td>
          </tr>
        </tfoot>
      </table>
    </div>

    <div class="section">
      <h2>Custos e Despesas Operacionais do Mês</h2>
      <table>
        <thead>
          <tr>
            <th>Data</th>
            <th>Descrição</th>
            <th class="num">Valor</th>
          </tr>
        </thead>
        <tbody>
          ${expenseRowsHtml}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="2"><strong>Total de Despesas</strong></td>
            <td class="num neg">- ${formatBRL(totalExpenses)}</td>
          </tr>
        </tfoot>
      </table>
    </div>

    ${salesSectionHtml}

    <div class="section allow-break">
      <h2>Detalhamento de Serviços Realizados (${combinedServiceEntries.length})</h2>
      <table>
        <thead>
          <tr>
            <th>Data</th>
            <th>Hora</th>
            <th>Cliente</th>
            <th>Serviço</th>
            <th>Barbeiro</th>
            <th>Pagamento</th>
            <th class="num">Valor</th>
          </tr>
        </thead>
        <tbody>
          ${completedAptsRowsHtml}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="6"><strong>Total em Atendimentos</strong></td>
            <td class="num"><strong>${formatBRL(servicesRevenue)}</strong></td>
          </tr>
        </tfoot>
      </table>
    </div>

    <div class="footer">
      <span>${escapeHtml(tenant.name)} • Fechamento Financeiro ${escapeHtml(selectedMonth)}</span>
      <span>Documento gerado em ${escapeHtml(generatedAt)}</span>
    </div>
  </div>
</body>
</html>`;

    const printWindow = window.open('', '_blank', 'width=960,height=800');
    if (printWindow) {
      printWindow.document.open();
      printWindow.document.write(reportHtml);
      printWindow.document.close();
      setTimeout(() => {
        try {
          printWindow.focus();
          printWindow.print();
        } catch {
          // Usuário pode clicar no botão "Salvar em PDF / Imprimir" na barra superior
        }
      }, 350);
      return;
    }

    // Fallback caso o navegador bloqueie pop-ups
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(reportHtml);
      doc.close();
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => document.body.removeChild(iframe), 1500);
      }, 350);
    } else {
      notify('Permita pop-ups no navegador para exportar o relatório em PDF.');
    }
  };

  const filteredClients = clients.filter(
    (c) =>
      c.name.toLowerCase().includes(clientSearch.toLowerCase()) ||
      c.phone.includes(clientSearch)
  );

  const allVisibleClientsSelected =
    filteredClients.length > 0 && filteredClients.every((c) => selectedClientIds.includes(c.id));

  // --- Cálculos do Dashboard Visual da Agenda do Mês ---
  const safeAgendaMonth = agendaMonth || currentMonth;
  const safeAgendaMonth = agendaMonth || currentMonth;

  // Comissão individual acumulada do barbeiro logado no mês selecionado
  const myMonthlyCommission = (() => {
    if (!isBarber || !currentBarber) {
      return { total: 0, servicesCount: 0, productsCount: 0 };
    }

    const serviceRate = Number(currentBarber.commission_percent || 0) / 100;
    const productRate = Number(currentBarber.product_commission_percent ?? 0) / 100;

    const myCompletedApts = scopedAppointments.filter(
      (a) => a.status === 'completed' && a.date?.startsWith(safeAgendaMonth)
    );

    const myPdvServices = cashMovements.filter(
      (m) =>
        m.barber_id === currentBarber.id &&
        m.entry_type === 'service' &&
        !m.appointment_id &&
        getLocalDateStr(m.created_at).startsWith(safeAgendaMonth)
    );

    const myPdvProducts = cashMovements.filter(
      (m) =>
        m.barber_id === currentBarber.id &&
        m.entry_type === 'product' &&
        getLocalDateStr(m.created_at).startsWith(safeAgendaMonth)
    );

    const aptsServiceComm = myCompletedApts.reduce(
      (acc, a) => acc + getAppointmentServiceAmount(a) * serviceRate,
      0
    );
    const aptsProductComm = myCompletedApts.reduce(
      (acc, a) => acc + getAppointmentProductsTotal(a) * productRate,
      0
    );
    const pdvServiceComm = myPdvServices.reduce(
      (acc, m) =>
        acc +
        (m.commission_amount != null
          ? Number(m.commission_amount)
          : Number(m.amount || 0) * serviceRate),
      0
    );
    const pdvProductComm = myPdvProducts.reduce(
      (acc, m) =>
        acc +
        (m.commission_amount != null
          ? Number(m.commission_amount)
          : Number(m.amount || 0) * productRate),
      0
    );

    const aptsProductsCount = myCompletedApts.reduce(
      (acc, a) => acc + (Array.isArray(a.selected_products) ? a.selected_products.length : 0),
      0
    );

    return {
      total: aptsServiceComm + aptsProductComm + pdvServiceComm + pdvProductComm,
      servicesCount: myCompletedApts.length + myPdvServices.length,
      productsCount: myPdvProducts.length + aptsProductsCount,
    };
  })();

  const [agendaYearNum, agendaMonthNum] = safeAgendaMonth.split('-').map(Number);
  const daysInAgendaMonth = new Date(agendaYearNum, agendaMonthNum, 0).getDate() || 30;

  const monthAgendaApts = scopedAppointments.filter((a) => a.date?.startsWith(safeAgendaMonth));
  const monthAgendaCompleted = monthAgendaApts.filter((a) => a.status === 'completed');
  const monthAgendaScheduled = monthAgendaApts.filter((a) => a.status === 'scheduled');
  const monthAgendaCancelled = monthAgendaApts.filter(
    (a) => a.status === 'cancelled' || a.status === 'no_show'
  );

  const monthAgendaTotal = monthAgendaApts.length;
  const monthCompletionRate = monthAgendaTotal
    ? Math.round((monthAgendaCompleted.length / monthAgendaTotal) * 100)
    : 0;
  const monthScheduledRate = monthAgendaTotal
    ? Math.round((monthAgendaScheduled.length / monthAgendaTotal) * 100)
    : 0;
  const monthCancelRate = monthAgendaTotal
    ? Math.round((monthAgendaCancelled.length / monthAgendaTotal) * 100)
    : 0;

  const monthDoneRevenue = monthAgendaCompleted.reduce(
    (acc, a) => acc + Number(a.price_snapshot || 0),
    0
  );
  const monthPendingRevenue = monthAgendaScheduled.reduce(
    (acc, a) => acc + Number(a.price_snapshot || 0),
    0
  );

  const dailyChartData = Array.from({ length: daysInAgendaMonth }, (_, i) => {
    const day = String(i + 1).padStart(2, '0');
    const fullDate = `${safeAgendaMonth}-${day}`;
    const dayApts = monthAgendaApts.filter((a) => a.date === fullDate);
    const completed = dayApts.filter((a) => a.status === 'completed').length;
    const scheduled = dayApts.filter((a) => a.status === 'scheduled').length;
    const cancelled = dayApts.filter(
      (a) => a.status === 'cancelled' || a.status === 'no_show'
    ).length;
    const revenue = dayApts
      .filter((a) => a.status !== 'cancelled' && a.status !== 'no_show')
      .reduce((acc, a) => acc + Number(a.price_snapshot || 0), 0);

    return {
      day,
      fullDate,
      total: dayApts.length,
      completed,
      scheduled,
      cancelled,
      revenue,
    };
  });

  const maxDayTotal = Math.max(...dailyChartData.map((d) => d.total), 1);

  const barberMonthStats = barbers
    .map((b) => {
      const bApts = monthAgendaApts.filter(
        (a) => a.barber_id === b.id && a.status !== 'cancelled' && a.status !== 'no_show'
      );
      return {
        id: b.id,
        name: b.name,
        count: bApts.length,
        revenue: bApts.reduce((acc, a) => acc + Number(a.price_snapshot || 0), 0),
      };
    })
    .sort((a, b) => b.count - a.count);
  const maxBarberMonthCount = Math.max(...barberMonthStats.map((b) => b.count), 1);

  const serviceMonthStats = services
    .map((s) => {
      const sApts = monthAgendaApts.filter(
        (a) => a.service_id === s.id && a.status !== 'cancelled' && a.status !== 'no_show'
      );
      return {
        id: s.id,
        name: s.name,
        count: sApts.length,
        revenue: sApts.reduce((acc, a) => acc + Number(a.price_snapshot || 0), 0),
      };
    })
    .filter((s) => s.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
  const maxServiceMonthCount = Math.max(...serviceMonthStats.map((s) => s.count), 1);

  const filteredAgendaAppointments = monthAgendaApts
    .filter((a) => {
      if (agendaDayFilter && a.date !== agendaDayFilter) return false;
      if (agendaStatusFilter === 'all') return true;
      if (agendaStatusFilter === 'cancelled') {
        return a.status === 'cancelled' || a.status === 'no_show';
      }
      return a.status === agendaStatusFilter;
    })
    .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-3xl bg-zinc-900/80 backdrop-blur border border-zinc-800">
        <BrandLogo
          title={tenant.name}
          badge={isBarber ? 'BARBEIRO' : 'GESTÃO'}
          subtitle={
            isBarber
              ? `Profissional: ${currentBarber?.name || profile?.full_name || 'Barbeiro'}`
              : `Proprietário: ${profile?.full_name || tenant.owner_name}`
          }
          logoUrl={tenant.logo_url}
        />

        <div className="flex flex-wrap items-center gap-2">
          {isManager && (
          <button
            onClick={() => {
              setBrandName(tenant.name || '');
              setBrandSlug(tenant.slug || '');
              setBrandOwnerName(tenant.owner_name || '');
              setBrandOwnerPhone(tenant.owner_phone || '');
              setBrandLogoUrl(tenant.logo_url || '');
              setMinCancelHours(String(tenant.min_cancel_hours ?? 2));
              setWorkingDays(Array.isArray(tenant.working_days) ? tenant.working_days : [1, 2, 3, 4, 5, 6]);
              setOpenTime(tenant.open_time || '09:00');
              setCloseTime(tenant.close_time || '19:30');
              setLunchStart(tenant.lunch_start || '12:00');
              setLunchEnd(tenant.lunch_end || '13:30');
              setSlotInterval(String(tenant.slot_interval || 40));
              setShowBrandModal(true);
            }}
            className="px-3.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-200 hover:border-amber-500/50 hover:text-white text-xs font-bold flex items-center gap-1.5 transition"
            title="Personalizar Marca, WhatsApp e Horários de Funcionamento"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" /> Configurar Loja
          </button>
          )}

          <button
            onClick={onCopyLink}
            className="px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-400 hover:bg-amber-500/25 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <Copy className="w-3.5 h-3.5" /> Copiar Link Exclusivo
          </button>

          {isManager && (
          <button
            onClick={() => { setWebhookUrl(tenant.whatsapp_webhook_url || ''); setShowWebhookConfig(!showWebhookConfig); }}
            className={`p-2 rounded-xl border transition ${
              tenant.whatsapp_webhook_url
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
            }`}
            title="Configurar Automação WhatsApp (Webhook)"
          >
            <Webhook className="w-3.5 h-3.5" />
          </button>
          )}

          <a
            href={`/b/${tenant.slug}`}
            target="_blank"
            rel="noreferrer"
            className="p-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white transition"
            title="Abrir página do cliente"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>

          <button
            onClick={onLogout}
            className="px-3.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-bold flex items-center gap-1.5 hover:border-zinc-700 transition"
          >
            <LogOut className="w-4 h-4" /> Sair
          </button>
        </div>
      </header>

      {showWebhookConfig && (
        <form onSubmit={handleSaveWebhook} className="mt-4 p-4 rounded-2xl bg-zinc-900 border border-emerald-500/30 flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[240px]">
            <p className="text-xs font-bold text-emerald-400 flex items-center gap-1.5 mb-1">
              <Webhook className="w-3.5 h-3.5" /> Disparo Automático no WhatsApp (Opcional via Evolution API / Z-API / Make / n8n)
            </p>
            <input
              type="url"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="Cole aqui a URL do seu Webhook (ex: https://seu-n8n.com/webhook/navalha)"
              className="w-full px-3.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
            />
          </div>
          <button type="submit" className="px-4 py-2.5 rounded-xl bg-emerald-500 text-zinc-950 font-black text-xs">
            Salvar Webhook
          </button>
        </form>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 my-5">
        <div className="p-4 rounded-2xl bg-zinc-900/70 border border-zinc-800/90">
          <div className="flex items-center justify-between text-zinc-400 text-xs">
            <span>{isBarber ? 'Minha Agenda Hoje' : 'Agenda Hoje'}</span>
            <Calendar className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-black text-white mt-1.5">{todayAppointments.length}</p>
          <p className="text-[11px] text-zinc-500 mt-0.5">clientes marcados hoje</p>
        </div>

        {modFluxoCaixa && (
          <div className="p-4 rounded-2xl bg-zinc-900/70 border border-amber-500/25">
            <div className="flex items-center justify-between text-amber-400 text-xs font-semibold">
              <span>{isBarber ? 'Meu Caixa' : 'Sessões Abertas'}</span>
              <Wallet className="w-4 h-4" />
            </div>
            <p className="text-2xl font-black text-white mt-1.5">
              {openCashSessions.length}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              {openCashSessions.length > 0 ? 'turno(s) operando agora' : 'nenhum caixa aberto'}
            </p>
          </div>
        )}

        {isManager && (
          <div className="p-4 rounded-2xl bg-zinc-900/70 border border-zinc-800/90">
            <div className="flex items-center justify-between text-zinc-400 text-xs">
              <span>Base de Clientes</span>
              <MessageCircle className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-2xl font-black text-white mt-1.5">{clients.length}</p>
            <p className="text-[11px] text-zinc-500 mt-0.5">contatos salvos para promoções</p>
          </div>
        )}
{isBarber && currentBarber && (
          <div className="p-4 rounded-2xl bg-zinc-900/70 border border-emerald-500/25">
            <div className="flex items-center justify-between text-emerald-400 text-xs font-semibold">
              <span>Minha Comissão ({safeAgendaMonth})</span>
              <TrendingUp className="w-4 h-4" />
            </div>
            <p className="text-2xl font-black text-emerald-400 mt-1.5">
              {myMonthlyCommission.total.toLocaleString('pt-BR', {
                style: 'currency',
                currency: 'BRL',
              })}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              {myMonthlyCommission.servicesCount} atend. ({currentBarber.commission_percent ?? 0}%)
              {myMonthlyCommission.productsCount > 0
                ? ` + ${myMonthlyCommission.productsCount} prod. (${currentBarber.product_commission_percent ?? 0}%)`
                : ''}
            </p>
          </div>
        )}
        {isManager && modFinanceiro && (
          <div className="p-4 rounded-2xl bg-zinc-900/70 border border-emerald-500/25">
            <div className="flex items-center justify-between text-emerald-400 text-xs font-semibold">
              <span>Lucro Líquido ({selectedMonth})</span>
              <TrendingUp className="w-4 h-4" />
            </div>
            <p className={`text-2xl font-black mt-1.5 ${netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              R$ {netProfit.toFixed(0)}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">livre após comissões e custos</p>
          </div>
        )}

        {isManager && modEstoque && !modFluxoCaixa && (
          <div className="p-4 rounded-2xl bg-zinc-900/70 border border-zinc-800/90">
            <div className="flex items-center justify-between text-zinc-400 text-xs">
              <span>Estoque Ativo</span>
              <Package className="w-4 h-4 text-amber-400" />
            </div>
            <p className="text-2xl font-black text-white mt-1.5">{totalStockItems} un.</p>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              {lowStockCount > 0 ? `${lowStockCount} produto(s) acabando` : 'níveis abastecidos'}
            </p>
          </div>
        )}
      </div>

      <nav className="flex flex-wrap gap-2 mb-6">
        {(isManager
          ? [
              { id: 'agenda', label: `Agenda (${scopedAppointments.length})`, icon: Calendar },
              ...(modFluxoCaixa
                ? [{ id: 'caixa', label: `Fluxo de Caixa${openCashSessions.length ? ` (${openCashSessions.length})` : ''}`, icon: Wallet }]
                : []),
              { id: 'clientes', label: `Clientes & Promoções (${clients.length})`, icon: Megaphone },
              ...(modServicos ? [{ id: 'servicos', label: `Serviços (${services.length})`, icon: Scissors }] : []),
              ...(modBarbeiros ? [{ id: 'barbeiros', label: `Barbeiros (${barbers.length})`, icon: Users }] : []),
              ...(modFinanceiro ? [{ id: 'financeiro', label: 'Financeiro Mensal', icon: BarChart3 }] : []),
              ...(modEstoque ? [{ id: 'estoque', label: `Estoque (${products.length})`, icon: Package }] : []),
            ]
          : [
              { id: 'agenda', label: `Minha Agenda (${scopedAppointments.length})`, icon: Calendar },
              ...(modFluxoCaixa ? [{ id: 'caixa', label: 'Meu Caixa / Turno', icon: Wallet }] : []),
            ]
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 transition ${
                active
                  ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-zinc-950 shadow-lg shadow-amber-500/20'
                  : 'bg-zinc-900/80 border border-zinc-800 text-zinc-300 hover:text-white hover:border-zinc-700'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* ABA AGENDA COM CALENDÁRIO INTERATIVO, DASHBOARD MENSAL E GESTÃO */}
      {activeTab === 'agenda' && (
        <div className="space-y-6">
          <AgendaCalendarReport
            appointments={scopedAppointments}
            services={services}
            barbers={barbers}
            barbershopName={tenant?.name || 'Minha Barbearia'}
            selectedMonth={safeAgendaMonth}
            onMonthChange={(nextMonth) => {
              if (nextMonth) {
                setAgendaMonth(nextMonth);
                setAgendaDayFilter(null);
              }
            }}
            onEditAppointment={openEditAppointmentModal}
            onConfirmWhatsApp={handleConfirmAppointmentWhatsApp}
            onUpdateStatus={(aptId, newStatus) => {
              const targetApt = appointments.find((item) => item.id === aptId);
              if (targetApt) updateAppointmentStatus(targetApt, newStatus);
            }}
          />

          <div className="bg-zinc-900/80 backdrop-blur border border-zinc-800 rounded-3xl p-6 space-y-6">
            {/* Cabeçalho + Botão Novo Agendamento + Seletor de Mês */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-black text-base text-white flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-amber-400" /> Agendamentos da Barbearia
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Dashboard visual mensal, criação manual, edição de horários, conclusão e repescagem
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowManualBookingModal(true)}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-black inline-flex items-center gap-1.5 transition shadow-lg shadow-amber-500/20"
                >
                  <Plus className="w-4 h-4" /> Novo agendamento
                </button>

                <input
                  type="month"
                  value={safeAgendaMonth}
                  onChange={(e) => {
                    if (e.target.value) {
                      setAgendaMonth(e.target.value);
                      setAgendaDayFilter(null);
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-bold text-white focus:border-amber-500 focus:outline-none"
                />
                <span className="text-[11px] font-bold px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-400">
                  Antecedência p/ cliente cancelar:{' '}
                  <strong className="text-amber-400">{tenant.min_cancel_hours ?? 2}h</strong>
                </span>
              </div>
            </div>

            {/* ================= DASHBOARD VISUAL DO MÊS ================= */}
            <div className="space-y-4">
              {/* 4 KPIs do Mês */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-4 rounded-2xl bg-zinc-950 border border-zinc-800">
                  <div className="flex items-center justify-between text-zinc-400 text-[11px] font-bold uppercase">
                    <span>Total no Mês</span>
                    <BarChart3 className="w-4 h-4 text-amber-400" />
                  </div>
                  <p className="text-2xl font-black text-white mt-1.5">{monthAgendaTotal}</p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    média de {(monthAgendaTotal / daysInAgendaMonth).toFixed(1)}/dia
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-zinc-950 border border-emerald-500/25">
                  <div className="flex items-center justify-between text-emerald-400 text-[11px] font-bold uppercase">
                    <span>Concluídos</span>
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <p className="text-2xl font-black text-emerald-400 mt-1.5">
                    {monthAgendaCompleted.length}
                    <span className="text-xs font-bold text-zinc-400 ml-1.5">
                      ({monthCompletionRate}%)
                    </span>
                  </p>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Realizado:{' '}
                    <strong className="text-emerald-400">R$ {monthDoneRevenue.toFixed(2)}</strong>
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-zinc-950 border border-amber-500/25">
                  <div className="flex items-center justify-between text-amber-400 text-[11px] font-bold uppercase">
                    <span>Agendados</span>
                    <Clock className="w-4 h-4" />
                  </div>
                  <p className="text-2xl font-black text-amber-400 mt-1.5">
                    {monthAgendaScheduled.length}
                    <span className="text-xs font-bold text-zinc-400 ml-1.5">
                      ({monthScheduledRate}%)
                    </span>
                  </p>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Previsto:{' '}
                    <strong className="text-amber-400">R$ {monthPendingRevenue.toFixed(2)}</strong>
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-zinc-950 border border-rose-500/25">
                  <div className="flex items-center justify-between text-rose-400 text-[11px] font-bold uppercase">
                    <span>Cancelados / Faltas</span>
                    <XCircle className="w-4 h-4" />
                  </div>
                  <p className="text-2xl font-black text-rose-400 mt-1.5">
                    {monthAgendaCancelled.length}
                    <span className="text-xs font-bold text-zinc-400 ml-1.5">
                      ({monthCancelRate}%)
                    </span>
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">taxa de perda no mês</p>
                </div>
              </div>

              {/* Gráfico de Barras Empilhadas por Dia do Mês */}
              <div className="p-4 sm:p-5 rounded-2xl bg-zinc-950 border border-zinc-800">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-wider text-white">
                      Volume Diário de Agendamentos ({safeAgendaMonth})
                    </h3>
                    <p className="text-[11px] text-zinc-500 mt-0.5">
                      Clique em qualquer dia no gráfico para filtrar a lista e editar os horários daquele dia
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-zinc-400">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400" /> Concluídos
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" /> Agendados
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" /> Cancel./Faltas
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto pb-1">
                  <div className="min-w-[540px] h-40 flex items-end gap-1 pt-5">
                    {dailyChartData.map((d) => {
                      const heightPct = d.total > 0 ? Math.max((d.total / maxDayTotal) * 100, 14) : 4;
                      const isDaySelected = agendaDayFilter === d.fullDate;
                      const isToday = d.fullDate === todayStr;

                      return (
                        <button
                          key={d.fullDate}
                          type="button"
                          onClick={() =>
                            setAgendaDayFilter((prev) => (prev === d.fullDate ? null : d.fullDate))
                          }
                          title={`Dia ${d.day}: ${d.total} total (${d.completed} concluídos, ${d.scheduled} agendados, ${d.cancelled} canc./faltas) • R$ ${d.revenue.toFixed(2)}`}
                          className={`group flex-1 h-full flex flex-col items-center justify-end rounded-lg px-0.5 py-1 transition ${
                            isDaySelected
                              ? 'bg-amber-500/15 ring-1 ring-amber-400'
                              : 'hover:bg-zinc-900'
                          }`}
                        >
                          {d.total > 0 && (
                            <span className="text-[9px] font-black text-zinc-400 group-hover:text-white mb-1 leading-none">
                              {d.total}
                            </span>
                          )}
                          <div className="w-full flex-1 flex items-end">
                            <div
                              style={{ height: `${heightPct}%` }}
                              className={`w-full rounded-t-md overflow-hidden flex flex-col justify-end transition-all ${
                                d.total === 0 ? 'bg-zinc-900' : ''
                              }`}
                            >
                              {d.cancelled > 0 && (
                                <div
                                  style={{ height: `${(d.cancelled / d.total) * 100}%` }}
                                  className="w-full bg-rose-500"
                                />
                              )}
                              {d.scheduled > 0 && (
                                <div
                                  style={{ height: `${(d.scheduled / d.total) * 100}%` }}
                                  className="w-full bg-amber-400"
                                />
                              )}
                              {d.completed > 0 && (
                                <div
                                  style={{ height: `${(d.completed / d.total) * 100}%` }}
                                  className="w-full bg-emerald-400"
                                />
                              )}
                            </div>
                          </div>
                          <span
                            className={`text-[10px] mt-1.5 font-bold ${
                              isDaySelected
                                ? 'text-amber-400'
                                : isToday
                                ? 'text-emerald-400'
                                : 'text-zinc-500'
                            }`}
                          >
                            {d.day}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Barra de Proporção Geral do Mês */}
                {monthAgendaTotal > 0 && (
                  <div className="mt-4 pt-3 border-t border-zinc-900">
                    <div className="w-full h-2 rounded-full bg-zinc-900 overflow-hidden flex">
                      <div
                        style={{ width: `${monthCompletionRate}%` }}
                        className="h-full bg-emerald-400 transition-all duration-500"
                      />
                      <div
                        style={{ width: `${monthScheduledRate}%` }}
                        className="h-full bg-amber-400 transition-all duration-500"
                      />
                      <div
                        style={{ width: `${monthCancelRate}%` }}
                        className="h-full bg-rose-500 transition-all duration-500"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Ranking Visual por Barbeiro + Serviços Mais Agendados */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-zinc-950 border border-zinc-800">
                  <h3 className="text-xs font-black uppercase tracking-wider text-zinc-300 mb-3 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-amber-400" /> Agendamentos por Barbeiro
                  </h3>
                  {barberMonthStats.length === 0 ? (
                    <p className="text-xs text-zinc-500">Nenhum barbeiro cadastrado.</p>
                  ) : (
                    <div className="space-y-3">
                      {barberMonthStats.map((b) => (
                        <div key={b.id}>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="font-bold text-zinc-200">{b.name}</span>
                            <span className="text-zinc-400">
                              <strong className="text-white">{b.count}</strong> atend. •{' '}
                              <span className="text-amber-400 font-bold">R$ {b.revenue.toFixed(0)}</span>
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-zinc-900 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 transition-all duration-500"
                              style={{ width: `${(b.count / maxBarberMonthCount) * 100}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-zinc-950 border border-zinc-800">
                  <h3 className="text-xs font-black uppercase tracking-wider text-zinc-300 mb-3 flex items-center gap-1.5">
                    <Scissors className="w-3.5 h-3.5 text-emerald-400" /> Serviços Mais Agendados
                  </h3>
                  {serviceMonthStats.length === 0 ? (
                    <p className="text-xs text-zinc-500">Nenhum serviço agendado neste mês.</p>
                  ) : (
                    <div className="space-y-3">
                      {serviceMonthStats.map((s) => (
                        <div key={s.id}>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="font-bold text-zinc-200">{s.name}</span>
                            <span className="text-zinc-400">
                              <strong className="text-white">{s.count}x</strong> •{' '}
                              <span className="text-emerald-400 font-bold">R$ {s.revenue.toFixed(0)}</span>
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-zinc-900 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300 transition-all duration-500"
                              style={{ width: `${(s.count / maxServiceMonthCount) * 100}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* ================= FILTROS DA LISTA DO MÊS ================= */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-zinc-800/80">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all', label: `Todos (${monthAgendaTotal})` },
                  { id: 'scheduled', label: `Agendados (${monthAgendaScheduled.length})` },
                  { id: 'completed', label: `Concluídos (${monthAgendaCompleted.length})` },
                  { id: 'cancelled', label: `Cancel./Faltas (${monthAgendaCancelled.length})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setAgendaStatusFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                      agendaStatusFilter === f.id
                        ? 'bg-amber-500 text-zinc-950 font-black'
                        : 'bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {agendaDayFilter && (
                <button
                  type="button"
                  onClick={() => setAgendaDayFilter(null)}
                  className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-400 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-amber-500/25 transition"
                >
                  <span>Dia filtrado: {agendaDayFilter}</span>
                  <XCircle className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* ================= LISTA DE AGENDAMENTOS ================= */}
            {filteredAgendaAppointments.length === 0 ? (
              <div className="text-center py-10 border border-dashed border-zinc-800 rounded-2xl">
                <p className="text-sm text-zinc-400 font-medium">
                  {appointments.length === 0
                    ? 'Nenhum agendamento recebido ainda.'
                    : 'Nenhum agendamento encontrado para o período/filtro selecionado.'}
                </p>
                {appointments.length === 0 && (
                  <button
                    onClick={onCopyLink}
                    className="mt-3 px-4 py-2 rounded-xl bg-amber-500/15 text-amber-400 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" /> Compartilhar Link com Clientes
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredAgendaAppointments.map((a) => {
                  const srv = services.find((s) => s.id === a.service_id);
                  const brb = barbers.find((b) => b.id === a.barber_id);
                  const phoneDigits = normalizePhoneForMatch(a.client_phone);
                  const clientRecord = clients.find(
                    (c) => normalizePhoneForMatch(c.phone_clean || c.phone) === phoneDigits
                  );
                  const extraProducts = Array.isArray(a.selected_products) ? a.selected_products : [];

                  return (
                    <div
                      key={a.id}
                      className="flex flex-wrap justify-between items-center gap-3 p-4 rounded-2xl bg-zinc-950/90 border border-zinc-800/90 hover:border-zinc-700 transition"
                    >
                      <div className="flex items-center gap-3.5">
                        <div className="px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-center shrink-0">
                          <p className="text-xs font-black text-amber-400">{a.time?.slice(0, 5)}</p>
                          <p className="text-[10px] text-zinc-500">{a.date}</p>
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-sm text-white">
                              {a.client_name}{' '}
                              <span className="text-xs font-normal text-zinc-500">• {a.client_phone}</span>
                            </p>
                            {(clientRecord?.no_show_count || 0) > 0 && (
                              <span className="px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-rose-400 text-[10px] font-bold">
                                {clientRecord.no_show_count} falta(s)
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-zinc-400 mt-0.5">
                            <span className="text-zinc-200 font-semibold">{srv?.name || 'Serviço'}</span>
                            {brb ? ` • Barbeiro: ${brb.name}` : ''}
                          </p>
                          {extraProducts.length > 0 && (
                            <p className="text-[11px] text-amber-400/90 mt-1 flex items-center gap-1">
                              <ShoppingBag className="w-3 h-3 shrink-0" />
                              <span>
                                Produtos: {extraProducts.map((p) => `${p.quantity}x ${p.name}`).join(', ')}
                              </span>
                            </p>
                          )}
                          {a.cancellation_reason && (a.status === 'cancelled' || a.status === 'no_show') && (
                            <p className="text-[11px] text-rose-400/90 mt-1">
                              Motivo: {a.cancellation_reason}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          onClick={() => handleConfirmAppointmentWhatsApp(a)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-xs font-bold hover:bg-emerald-500/25 transition inline-flex items-center gap-1.5"
                        >
                          <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                        </button>

                        {a.payment_method && <PaymentMethodBadge method={a.payment_method} />}

                        <span className="px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-amber-400 text-xs font-black">
                          R$ {Number(a.price_snapshot).toFixed(2)}
                        </span>

                        <button
                          onClick={() => openEditAppointmentModal(a)}
                          className="px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-200 hover:border-amber-500/50 hover:text-amber-400 text-xs font-bold transition inline-flex items-center gap-1.5"
                          title="Alterar horário no mesmo dia, data, barbeiro ou serviço"
                        >
                          <CalendarClock className="w-3.5 h-3.5" /> Editar Horário
                        </button>

                        {a.status === 'scheduled' ? (
                          <>
                            <button
                              onClick={() => updateAppointmentStatus(a, 'completed')}
                              className="px-3.5 py-1.5 rounded-xl bg-amber-500 text-zinc-950 text-xs font-black hover:bg-amber-400 transition"
                            >
                              Concluir
                            </button>
                            <button
                              onClick={() => updateAppointmentStatus(a, 'no_show')}
                              className="px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-300 text-xs font-bold hover:text-rose-400 transition inline-flex items-center gap-1"
                              title="Marcar falta sem aviso"
                            >
                              <UserX className="w-3.5 h-3.5" /> Faltou
                            </button>
                            <button
                              onClick={() => updateAppointmentStatus(a, 'cancelled')}
                              className="px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-400 text-xs font-bold hover:bg-rose-500/25 transition"
                            >
                              Cancelar
                            </button>
                          </>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-3 py-1 rounded-full text-xs font-bold ${
                                a.status === 'completed'
                                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20'
                                  : a.status === 'no_show'
                                  ? 'bg-amber-500/15 text-amber-400 border border-amber-500/20'
                                  : 'bg-rose-500/15 text-rose-400 border border-rose-500/20'
                              }`}
                            >
                              {a.status === 'completed'
                                ? 'Concluído'
                                : a.status === 'no_show'
                                ? 'Faltou (No-show)'
                                : 'Cancelado'}
                            </span>

                            {(a.status === 'cancelled' || a.status === 'no_show') && (
                              <>
                                <button
                                  onClick={() => handleNotifyCancellationWhatsApp(a)}
                                  className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-[11px] text-zinc-300 hover:text-white font-bold"
                                  title="Confirmar cancelamento para o cliente"
                                >
                                  Avisar Cliente
                                </button>
                                <button
                                  onClick={() => handleOpenRepescagem(a)}
                                  className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-[11px] text-amber-400 hover:bg-amber-500/25 font-bold"
                                  title="Oferecer esse horário vago para outros clientes"
                                >
                                  Repescar Vaga
                                </button>
                              </>
                            )}
                          </div>
                        )}

                        <button
                          onClick={() => handleDeleteAppointment(a)}
                          className="p-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-500 hover:border-rose-500/40 hover:text-rose-400 transition"
                          title="Excluir agendamento permanentemente"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ABA FLUXO DE CAIXA POR BARBEIRO E SESSÃO / TURNO */}
      {activeTab === 'caixa' && modFluxoCaixa && (
        <div className="space-y-6">
          {/* Cabeçalho & Sessões Abertas */}
          <div className="bg-zinc-900/80 backdrop-blur border border-zinc-800 rounded-3xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-black text-base text-white flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-amber-400" />
                  {isManager ? 'Fluxo de Caixa por Barbeiro & Turno' : `Meu Caixa & Turno — ${currentBarber?.name || 'Barbeiro'}`}
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Cada barbeiro abre sua sessão com fundo de troco, lança serviços/produtos do estoque e fecha com conferência de gaveta
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isManager && (
                  <>
                    <input
                      type="month"
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(e.target.value)}
                      className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-bold text-white focus:border-amber-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleExportMonthlyCashFlowPdf}
                      className="px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-amber-500/40 hover:bg-amber-500/15 text-amber-400 text-xs font-black inline-flex items-center gap-1.5 transition"
                    >
                      <Printer className="w-3.5 h-3.5" /> Exportar Mensal PDF
                    </button>
                    <button
                      type="button"
                      onClick={handleExportMonthlyCashFlowCsv}
                      className="px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-emerald-500/40 hover:bg-emerald-500/15 text-emerald-400 text-xs font-black inline-flex items-center gap-1.5 transition"
                    >
                      <ArrowDownCircle className="w-3.5 h-3.5" /> CSV
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={handleOpenCashSessionModal}
                  disabled={cashActionLoading}
                  className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 text-xs font-black inline-flex items-center gap-1.5 transition shadow-lg shadow-amber-500/20"
                >
                  <Plus className="w-4 h-4" /> Abrir Nova Sessão
                </button>
              </div>
            </div>

            {openCashSessions.length === 0 ? (
              <div className="p-8 rounded-2xl bg-zinc-950/80 border border-dashed border-zinc-800 text-center space-y-2">
                <Wallet className="w-8 h-8 text-zinc-600 mx-auto" />
                <p className="text-sm font-bold text-zinc-300">Nenhuma sessão de caixa aberta no momento</p>
                <p className="text-xs text-zinc-500">
                  Clique em <strong>Abrir Nova Sessão</strong> para iniciar o turno de um barbeiro e liberar o PDV.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {openCashSessions.map((sess) => {
                  const brb = barbers.find((b) => b.id === sess.barber_id);
                  const sum = computeSessionSummary(sess);
                  const selected = activeCashSession?.id === sess.id;
                  return (
                    <div
                      key={sess.id}
                      onClick={() => setSelectedSessionId(sess.id)}
                      className={`cursor-pointer p-4 rounded-2xl border transition space-y-3 ${
                        selected
                          ? 'bg-amber-500/10 border-amber-500 shadow-lg shadow-amber-500/10'
                          : 'bg-zinc-950/90 border-zinc-800 hover:border-zinc-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                            <p className="font-black text-sm text-white">{brb?.name || 'Barbeiro'}</p>
                          </div>
                          <p className="text-[11px] text-zinc-400 mt-0.5">
                            Turno: <strong className="text-amber-400">{getCashShiftLabel(sess.shift_label)}</strong> •{' '}
                            {new Date(sess.opened_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 text-[10px] font-black uppercase">
                          Aberta
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div className="p-2 rounded-xl bg-zinc-900/90 border border-zinc-800/80">
                          <span className="text-zinc-500 block">Faturado</span>
                          <strong className="text-white text-xs">R$ {sum.totalSales.toFixed(2)}</strong>
                        </div>
                        <div className="p-2 rounded-xl bg-zinc-900/90 border border-zinc-800/80">
                          <span className="text-zinc-500 block">Gaveta Esperada</span>
                          <strong className="text-amber-400 text-xs">R$ {sum.expectedCash.toFixed(2)}</strong>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] text-zinc-500">
                          {sum.movements.length} lançamento(s)
                        </span>
                        <button
                          type="button"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            handleOpenCloseSessionModal(sess);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 hover:bg-rose-500/25 text-[11px] font-black transition"
                        >
                          Fechar Sessão
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Painel Operacional da Sessão Selecionada (KPIs + PDV + Extrato) */}
          {activeCashSession && activeCashSummary && (
            <div className="space-y-6">
              <div className="bg-zinc-900/80 backdrop-blur border border-zinc-800 rounded-3xl p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-black text-base text-white flex items-center gap-2">
                      <Calculator className="w-4 h-4 text-amber-400" />
                      Operando Sessão: {activeCashBarber?.name || 'Barbeiro'} — Turno {getCashShiftLabel(activeCashSession.shift_label)}
                    </h3>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Comissões configuradas: <strong className="text-amber-400">{Number(activeCashBarber?.commission_percent || 0)}% Serviços</strong> •{' '}
                      <strong className="text-sky-400">{Number(activeCashBarber?.product_commission_percent ?? 0)}% Produtos</strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleExportSessionPdf(activeCashSession)}
                      className="px-3.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 hover:border-amber-500/50 text-xs font-bold text-zinc-200 inline-flex items-center gap-1.5 transition"
                    >
                      <Printer className="w-3.5 h-3.5 text-amber-400" /> Comprovante PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenCloseSessionModal(activeCashSession)}
                      className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-zinc-950 text-xs font-black inline-flex items-center gap-1.5 transition"
                    >
                      <Lock className="w-3.5 h-3.5" /> Conferir & Fechar Caixa
                    </button>
                  </div>
                </div>

                {/* 6 KPIs da Sessão */}
                <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
                  <div className="p-3.5 rounded-2xl bg-zinc-950/90 border border-emerald-500/30">
                    <p className="text-[11px] text-zinc-400">Faturado Sessão</p>
                    <p className="text-lg font-black text-emerald-400 mt-0.5">
                      R$ {activeCashSummary.totalSales.toFixed(2)}
                    </p>
                    <p className="text-[10px] text-zinc-500">
                      Serv. R$ {activeCashSummary.totalServices.toFixed(0)} • Prod. R$ {activeCashSummary.totalProducts.toFixed(0)}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-zinc-950/90 border border-zinc-800">
                    <p className="text-[11px] text-emerald-400 flex items-center gap-1"><QrCode className="w-3 h-3" /> Pix</p>
                    <p className="text-lg font-black text-white mt-0.5">R$ {activeCashSummary.totalPix.toFixed(2)}</p>
                    <p className="text-[10px] text-zinc-500">entradas instantâneas</p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-zinc-950/90 border border-zinc-800">
                    <p className="text-[11px] text-sky-400 flex items-center gap-1"><CreditCard className="w-3 h-3" /> Cartão</p>
                    <p className="text-lg font-black text-white mt-0.5">R$ {activeCashSummary.totalCard.toFixed(2)}</p>
                    <p className="text-[10px] text-zinc-500">crédito e débito</p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-zinc-950/90 border border-amber-500/30">
                    <p className="text-[11px] text-amber-400 flex items-center gap-1"><Banknote className="w-3 h-3" /> Gaveta Esperada</p>
                    <p className="text-lg font-black text-amber-300 mt-0.5">R$ {activeCashSummary.expectedCash.toFixed(2)}</p>
                    <p className="text-[10px] text-zinc-500">
                      Troco R$ {activeCashSummary.openingAmount.toFixed(0)} + Din. R$ {activeCashSummary.totalCash.toFixed(0)}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-zinc-950/90 border border-zinc-800">
                    <p className="text-[11px] text-amber-400">Comissão Barbeiro</p>
                    <p className="text-lg font-black text-white mt-0.5">
                      R$ {activeCashSummary.barberCommissionTotal.toFixed(2)}
                    </p>
                    <p className="text-[10px] text-zinc-500">acumulado no turno</p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-zinc-950/90 border border-zinc-800">
                    <p className="text-[11px] text-zinc-400">
                      {isManager ? 'Líquido Barbearia' : 'Fundo de Troco'}
                    </p>
                    <p className="text-lg font-black text-white mt-0.5">
                      R$ {(isManager ? activeCashSummary.houseNet : activeCashSummary.openingAmount).toFixed(2)}
                    </p>
                    <p className="text-[10px] text-zinc-500">
                      {isManager ? 'após comissões' : `Sup +${activeCashSummary.totalSuprimentos.toFixed(0)} / San -${activeCashSummary.totalSangrias.toFixed(0)}`}
                    </p>
                  </div>
                </div>

                {/* Agenda de Hoje pendente de lançamento nesta sessão */}
                {(() => {
                  const postedAptIds = new Set(
                    cashMovements.filter((m) => m.appointment_id).map((m) => m.appointment_id)
                  );
                  const pendingTodayApts = scopedAppointments
                    .filter(
                      (a) =>
                        a.date === todayStr &&
                        (a.status === 'scheduled' || a.status === 'completed') &&
                        (!a.barber_id || a.barber_id === activeCashSession.barber_id) &&
                        !postedAptIds.has(a.id)
                    )
                    .sort((a, b) => (a.time || '').localeCompare(b.time || ''));

                  if (pendingTodayApts.length === 0) return null;

                  return (
                    <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/30 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-xs font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5" />
                            Agenda de Hoje Pendente no Caixa ({pendingTodayApts.length})
                          </h4>
                          <p className="text-[11px] text-zinc-400 mt-0.5">
                            Clique em <strong>Lançar no Caixa</strong> para concluir e registrar o valor automaticamente neste turno
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {pendingTodayApts.map((apt) => {
                          const srv = services.find((s) => s.id === apt.service_id);
                          return (
                            <div
                              key={apt.id}
                              className="flex items-center justify-between gap-3 p-3 rounded-xl bg-zinc-950/90 border border-zinc-800"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-black text-amber-400">
                                    {apt.time?.slice(0, 5)}
                                  </span>
                                  <span className="text-xs font-bold text-white truncate">
                                    {apt.client_name}
                                  </span>
                                  {apt.status === 'completed' && (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-bold">
                                      Concluído
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                                  {srv?.name || 'Serviço'} • R$ {Number(apt.price_snapshot || srv?.price || 0).toFixed(2)} •{' '}
                                  {getCashPaymentLabel(apt.payment_method)}
                                </p>
                              </div>

                              <button
                                type="button"
                                disabled={cashActionLoading}
                                onClick={() => handlePullAppointmentIntoActiveSession(apt)}
                                className="shrink-0 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 text-[11px] font-black transition"
                              >
                                {apt.status === 'completed' ? 'Puxar p/ Caixa' : 'Concluir & Lançar'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* PDV Rápido da Sessão (Serviços, Produtos do Estoque, Suprimento, Sangria) */}
                <form onSubmit={handleAddCashMovement} className="p-5 rounded-2xl bg-zinc-950/90 border border-zinc-800 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black uppercase tracking-wider text-zinc-300">
                      Lançar na Sessão (PDV)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        ...(modServicos ? [{ id: 'service', label: 'Serviço', icon: Scissors }] : []),
                        ...(modEstoque ? [{ id: 'product', label: 'Produto Estoque', icon: ShoppingBag }] : []),
                        { id: 'suprimento', label: 'Suprimento (+)', icon: ArrowUpCircle },
                        { id: 'sangria', label: 'Sangria (-)', icon: ArrowDownCircle },
                      ].map((opt) => {
                        const Icon = opt.icon;
                        const active = cashEntryType === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setCashEntryType(opt.id);
                              setCashSelectedServiceId('');
                              setCashSelectedProductId('');
                              setCashEntryUnitPrice('');
                              setCashEntryDesc('');
                              setCashEntryQty('1');
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-black inline-flex items-center gap-1.5 transition ${
                              active
                                ? opt.id === 'sangria'
                                  ? 'bg-rose-500 text-zinc-950'
                                  : opt.id === 'suprimento'
                                    ? 'bg-emerald-500 text-zinc-950'
                                    : 'bg-amber-500 text-zinc-950'
                                : 'bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" /> {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    {cashEntryType === 'service' && (
                      <select
                        value={cashSelectedServiceId}
                        onChange={(e) => {
                          const id = e.target.value;
                          setCashSelectedServiceId(id);
                          const found = services.find((s) => s.id === id);
                          if (found) {
                            setCashEntryUnitPrice(String(found.price || ''));
                            setCashEntryDesc(found.name);
                          }
                        }}
                        className="lg:col-span-2 px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white"
                      >
                        <option value="">Selecione um serviço do catálogo...</option>
                        {services.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} — R$ {Number(s.price || 0).toFixed(2)}
                          </option>
                        ))}
                      </select>
                    )}

                    {cashEntryType === 'product' && (
                      <select
                        value={cashSelectedProductId}
                        onChange={(e) => {
                          const id = e.target.value;
                          setCashSelectedProductId(id);
                          const found = products.find((p) => p.id === id);
                          if (found) {
                            setCashEntryUnitPrice(String(found.sale_price || ''));
                            setCashEntryDesc(found.name);
                          }
                        }}
                        className="lg:col-span-2 px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white"
                      >
                        <option value="">Selecione um produto do estoque...</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id} disabled={Number(p.stock_qty || 0) <= 0}>
                            {p.name} — R$ {Number(p.sale_price || 0).toFixed(2)} (Saldo: {p.stock_qty} un.)
                          </option>
                        ))}
                      </select>
                    )}

                    {(cashEntryType === 'suprimento' || cashEntryType === 'sangria') && (
                      <input
                        type="text"
                        required
                        placeholder={
                          cashEntryType === 'suprimento'
                            ? 'Motivo (ex: Reforço de troco)'
                            : 'Motivo (ex: Vale barbeiro, café, cofre)'
                        }
                        value={cashEntryDesc}
                        onChange={(e) => setCashEntryDesc(e.target.value)}
                        className="lg:col-span-2 px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white"
                      />
                    )}

                    {cashEntryType === 'product' ? (
                      <input
                        type="number"
                        min="1"
                        required
                        placeholder="Qtd"
                        value={cashEntryQty}
                        onChange={(e) => setCashEntryQty(e.target.value)}
                        className="px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white"
                      />
                    ) : (
                      <input
                        type="text"
                        placeholder="Cliente (opcional)"
                        value={cashEntryClient}
                        onChange={(e) => setCashEntryClient(e.target.value)}
                        className="px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white"
                      />
                    )}

                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      placeholder={cashEntryType === 'product' ? 'Preço un. (R$)' : 'Valor (R$)'}
                      value={cashEntryUnitPrice}
                      onChange={(e) => setCashEntryUnitPrice(e.target.value)}
                      className="px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white"
                    />

                    {cashEntryType === 'service' || cashEntryType === 'product' ? (
                      <select
                        value={cashPaymentMethod}
                        onChange={(e) => setCashPaymentMethod(e.target.value)}
                        className="px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-bold text-white"
                      >
                        {CASH_PAYMENT_OPTIONS.map((pm) => (
                          <option key={pm.id} value={pm.id}>
                            {pm.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="px-3.5 py-2.5 rounded-xl bg-zinc-900/60 border border-zinc-800 text-xs font-bold text-amber-400 flex items-center">
                        Espécie (Gaveta)
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <p className="text-[11px] text-zinc-400">
                      {cashEntryType === 'service' && (
                        <>
                          Comissão estimada ({Number(activeCashBarber?.commission_percent || 0)}%):{' '}
                          <strong className="text-amber-400">
                            R$ {(((Number(cashEntryUnitPrice) || 0) * Number(activeCashBarber?.commission_percent || 0)) / 100).toFixed(2)}
                          </strong>
                        </>
                      )}
                      {cashEntryType === 'product' && (
                        <>
                          Total: <strong className="text-white">R$ {((Number(cashEntryUnitPrice) || 0) * Math.max(1, parseInt(cashEntryQty, 10) || 1)).toFixed(2)}</strong> • Comissão ({Number(activeCashBarber?.product_commission_percent ?? 0)}%):{' '}
                          <strong className="text-sky-400">
                            R$ {(((Number(cashEntryUnitPrice) || 0) * Math.max(1, parseInt(cashEntryQty, 10) || 1) * Number(activeCashBarber?.product_commission_percent ?? 0)) / 100).toFixed(2)}
                          </strong>
                        </>
                      )}
                      {cashEntryType === 'suprimento' && 'Soma diretamente ao dinheiro esperado na gaveta.'}
                      {cashEntryType === 'sangria' && 'Subtrai diretamente do dinheiro esperado na gaveta.'}
                    </p>
                    <button
                      type="submit"
                      disabled={cashActionLoading}
                      className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-black text-xs inline-flex items-center gap-1.5 transition"
                    >
                      <Plus className="w-4 h-4" /> {cashActionLoading ? 'Registrando...' : 'Registrar Lançamento'}
                    </button>
                  </div>
                </form>

                {/* Extrato da Sessão Aberta */}
                <div>
                  <h4 className="font-black text-xs uppercase tracking-wider text-zinc-400 mb-3">
                    Extrato desta Sessão ({activeCashSummary.movements.length})
                  </h4>
                  {activeCashSummary.movements.length === 0 ? (
                    <p className="text-xs text-zinc-500 py-6 text-center border border-dashed border-zinc-800 rounded-2xl">
                      Nenhum lançamento registrado nesta sessão ainda.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {activeCashSummary.movements.map((mov) => (
                        <div
                          key={mov.id}
                          className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-zinc-950/90 border border-zinc-800/90"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                                  mov.entry_type === 'service'
                                    ? 'bg-amber-500/15 text-amber-400'
                                    : mov.entry_type === 'product'
                                      ? 'bg-sky-500/15 text-sky-400'
                                      : mov.entry_type === 'suprimento'
                                        ? 'bg-emerald-500/15 text-emerald-400'
                                        : 'bg-rose-500/15 text-rose-400'
                                }`}
                              >
                                {mov.entry_type === 'service'
                                  ? 'Serviço'
                                  : mov.entry_type === 'product'
                                    ? `Produto (${mov.quantity}x)`
                                    : mov.entry_type === 'suprimento'
                                      ? 'Suprimento'
                                      : 'Sangria'}
                              </span>
                              <span className="text-xs font-bold text-white">{mov.description}</span>
                              {mov.client_name && (
                                <span className="text-[11px] text-zinc-400">• {mov.client_name}</span>
                              )}
                            </div>
                            <p className="text-[11px] text-zinc-500 mt-1">
                              {new Date(mov.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} •{' '}
                              {getCashPaymentLabel(mov.payment_method)}
                              {Number(mov.commission_amount || 0) > 0 && (
                                <> • Comissão: <strong className="text-amber-400">R$ {Number(mov.commission_amount).toFixed(2)}</strong></>
                              )}
                            </p>
                          </div>

                          <div className="flex items-center gap-3">
                            <span
                              className={`text-sm font-black ${
                                mov.entry_type === 'sangria' ? 'text-rose-400' : 'text-emerald-400'
                              }`}
                            >
                              {mov.entry_type === 'sangria' ? '-' : '+'} R$ {Number(mov.amount || 0).toFixed(2)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeleteCashMovement(mov)}
                              className="p-2 rounded-xl bg-zinc-900 text-rose-400 hover:bg-rose-500/20 transition"
                              title="Estornar lançamento"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Histórico e Auditoria de Sessões (Dono/SuperAdmin veem todos; Barbeiro vê os seus) */}
          <div className="bg-zinc-900/80 backdrop-blur border border-zinc-800 rounded-3xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-black text-sm text-white">Histórico & Conferência de Turnos</h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Acompanhe fechamentos, sobras/faltas de gaveta e comissões por barbeiro
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isManager && (
                  <select
                    value={cashHistoryBarberFilter}
                    onChange={(e) => setCashHistoryBarberFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-bold text-white"
                  >
                    <option value="all">Todos os Barbeiros</option>
                    {barbers.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                )}
                <select
                  value={cashHistoryStatusFilter}
                  onChange={(e) => setCashHistoryStatusFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-bold text-white"
                >
                  <option value="all">Todos os Status</option>
                  <option value="open">Abertas</option>
                  <option value="closed">Fechadas</option>
                </select>
              </div>
            </div>

            {(() => {
              const filteredHistory = scopedCashSessions.filter((cs) => {
                if (isManager && cashHistoryBarberFilter !== 'all' && cs.barber_id !== cashHistoryBarberFilter) return false;
                if (cashHistoryStatusFilter !== 'all' && cs.status !== cashHistoryStatusFilter) return false;
                return true;
              });

              if (filteredHistory.length === 0) {
                return (
                  <p className="text-xs text-zinc-500 py-8 text-center border border-dashed border-zinc-800 rounded-2xl">
                    Nenhuma sessão registrada para este filtro.
                  </p>
                );
              }

              return (
                <div className="overflow-x-auto border border-zinc-800 rounded-2xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-zinc-950 border-b border-zinc-800 text-zinc-400 uppercase text-[10px]">
                      <tr>
                        <th className="py-3 px-4">Barbeiro / Turno</th>
                        <th className="py-3 px-3">Status</th>
                        <th className="py-3 px-3 text-right">Faturado</th>
                        <th className="py-3 px-3 text-right">Comissão</th>
                        <th className="py-3 px-3 text-right">Esperado / Contado</th>
                        <th className="py-3 px-3 text-right">Diferença</th>
                        <th className="py-3 px-4 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/80 bg-zinc-950/60">
                      {filteredHistory.map((sess) => {
                        const brb = barbers.find((b) => b.id === sess.barber_id);
                        const sum = computeSessionSummary(sess);
                        const diff = sess.status === 'closed' ? Number(sess.cash_difference || 0) : 0;
                        return (
                          <tr key={sess.id} className="hover:bg-zinc-900/50">
                            <td className="py-3 px-4">
                              <p className="font-bold text-white">{brb?.name || 'Barbeiro'}</p>
                              <p className="text-[11px] text-zinc-500">
                                {getCashShiftLabel(sess.shift_label)} • {new Date(sess.opened_at).toLocaleDateString('pt-BR')}
                              </p>
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                                  sess.status === 'open'
                                    ? 'bg-emerald-500/15 text-emerald-400'
                                    : 'bg-zinc-800 text-zinc-300'
                                }`}
                              >
                                {sess.status === 'open' ? 'Aberta' : 'Fechada'}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right font-bold text-white">
                              R$ {sum.totalSales.toFixed(2)}
                            </td>
                            <td className="py-3 px-3 text-right font-bold text-amber-400">
                              R$ {sum.barberCommissionTotal.toFixed(2)}
                            </td>
                            <td className="py-3 px-3 text-right text-zinc-300">
                              R$ {sum.expectedCash.toFixed(2)}
                              {sess.status === 'closed' && (
                                <span className="block text-[10px] text-zinc-500">
                                  Contado: R$ {Number(sess.counted_cash ?? 0).toFixed(2)}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right font-black">
                              {sess.status === 'open' ? (
                                <span className="text-zinc-500">—</span>
                              ) : diff === 0 ? (
                                <span className="text-emerald-400">Batido</span>
                              ) : diff > 0 ? (
                                <span className="text-sky-400">+R$ {diff.toFixed(2)}</span>
                              ) : (
                                <span className="text-rose-400">-R$ {Math.abs(diff).toFixed(2)}</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleExportSessionPdf(sess)}
                                className="px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-200 hover:border-amber-500/50 text-[11px] font-bold inline-flex items-center gap-1"
                              >
                                <Printer className="w-3 h-3 text-amber-400" /> PDF
                              </button>
                              {isManager && sess.status === 'closed' && (
                                <button
                                  type="button"
                                  onClick={() => handleReopenCashSession(sess)}
                                  className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400 hover:bg-amber-500/25 text-[11px] font-bold inline-flex items-center gap-1"
                                >
                                  <RotateCcw className="w-3 h-3" /> Reabrir
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* ABA CLIENTES & PROMOÇÕES */}
      {activeTab === 'clientes' && isManager && (
        <div className="space-y-6">
          <div className="bg-zinc-900/80 backdrop-blur border border-amber-500/30 rounded-3xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="font-black text-base text-white flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-amber-400" />
                  {repescagemSlot
                    ? `Repescagem de Horário Livre (${repescagemSlot.date} às ${repescagemSlot.time})`
                    : 'Campanha Promocional via WhatsApp'}
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Personalize o texto abaixo (use <strong>{'{nome}'}</strong> para inserir automaticamente o nome de cada cliente), selecione todos ou escolha clientes e clique em <strong>Disparar em Massa</strong>
                </p>
              </div>
              {repescagemSlot && (
                <button
                  onClick={() => {
                    setRepescagemSlot(null);
                    setPromoTemplate(
                      `Fala {nome}! Tudo certo? Passando para avisar que estamos com horários especiais essa semana aqui na ${tenant.name}. Garanta seu horário pelo link: ${window.location.origin}/b/${tenant.slug}`
                    );
                  }}
                  className="text-xs text-zinc-400 hover:text-white underline"
                >
                  Voltar para texto padrão
                </button>
              )}
            </div>

            <textarea
              rows={3}
              value={promoTemplate}
              onChange={(e) => setPromoTemplate(e.target.value)}
              className="w-full p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-200 focus:border-amber-500 focus:outline-none"
            />

            <div className="mt-4 pt-4 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={toggleSelectAllClients}
                  className="px-3.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-bold text-zinc-200 hover:border-amber-500/50 transition"
                >
                  {allVisibleClientsSelected
                    ? 'Desmarcar Todos'
                    : `Selecionar Todos (${filteredClients.length})`}
                </button>
                <span className="text-xs text-zinc-400">
                  <strong className="text-amber-400">{selectedClientIds.length}</strong> selecionado(s)
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {tenant?.whatsapp_webhook_url && (
                  <button
                    type="button"
                    disabled={selectedClientIds.length === 0 || bulkWebhookSending}
                    onClick={handleBulkPromoWebhook}
                    className="px-4 py-2 rounded-xl bg-amber-500 text-zinc-950 text-xs font-black hover:bg-amber-400 disabled:opacity-40 transition inline-flex items-center gap-1.5"
                  >
                    <Webhook className="w-3.5 h-3.5" />
                    {bulkWebhookSending
                      ? 'Disparando via Webhook...'
                      : `Disparar Automático via Webhook (${selectedClientIds.length})`}
                  </button>
                )}
                <button
                  type="button"
                  disabled={selectedClientIds.length === 0}
                  onClick={handleStartBulkQueue}
                  className="px-4 py-2 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-black hover:bg-emerald-400 disabled:opacity-40 transition inline-flex items-center gap-1.5 shadow-lg shadow-emerald-500/15"
                >
                  <Send className="w-3.5 h-3.5" /> Disparar em Massa ({selectedClientIds.length})
                </button>
              </div>
            </div>
          </div>

          <div className="bg-zinc-900/80 backdrop-blur border border-zinc-800 rounded-3xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div>
                <h3 className="font-black text-base text-white">
                  Carteira de Clientes ({clients.length})
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Alimentada automaticamente a cada agendamento realizado no seu link exclusivo
                </p>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-2.5" />
                <input
                  type="text"
                  placeholder="Buscar por nome ou telefone..."
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>

            <form onSubmit={handleAddClientManual} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-6">
              <input
                type="text"
                required
                placeholder="Nome do cliente"
                value={newClientName}
                onChange={(e) => setNewClientName(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
              />
              <input
                type="text"
                required
                placeholder="WhatsApp (ex: 82 99999-9999)"
                value={newClientPhone}
                onChange={(e) => setNewClientPhone(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
              />
              <button
                type="submit"
                className="py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-amber-400 font-bold text-xs flex items-center justify-center gap-1.5 transition"
              >
                <Plus className="w-4 h-4" /> Adicionar Cliente Manualmente
              </button>
            </form>

            {filteredClients.length === 0 ? (
              <p className="text-sm text-zinc-400 py-8 text-center border border-dashed border-zinc-800 rounded-2xl">
                Nenhum cliente encontrado. Assim que alguém agendar pelo seu link, aparecerá aqui automaticamente.
              </p>
            ) : (
              <div className="overflow-x-auto border border-zinc-800 rounded-2xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-950 border-b border-zinc-800 text-zinc-400 uppercase tracking-wider text-[11px]">
                    <tr>
                      <th className="py-3.5 px-4 w-10">
                        <input
                          type="checkbox"
                          checked={allVisibleClientsSelected}
                          onChange={toggleSelectAllClients}
                          className="accent-amber-500 w-4 h-4 rounded cursor-pointer"
                          title="Selecionar todos"
                        />
                      </th>
                      <th className="py-3.5 px-4">Cliente</th>
                      <th className="py-3.5 px-4">WhatsApp</th>
                      <th className="py-3.5 px-4">Histórico</th>
                      <th className="py-3.5 px-4">Última Visita</th>
                      <th className="py-3.5 px-4 text-right">Disparo Direto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/80 bg-zinc-950/60">
                    {filteredClients.map((c) => {
                      const isSelected = selectedClientIds.includes(c.id);
                      return (
                        <tr
                          key={c.id}
                          className={`hover:bg-zinc-900/50 transition ${isSelected ? 'bg-amber-500/5' : ''}`}
                        >
                          <td className="py-3.5 px-4">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectClient(c.id)}
                              className="accent-amber-500 w-4 h-4 rounded cursor-pointer"
                            />
                          </td>
                          <td className="py-3.5 px-4 font-bold text-white text-sm">{c.name}</td>
                          <td className="py-3.5 px-4 text-zinc-300 font-medium">{c.phone}</td>
                          <td className="py-3.5 px-4 space-x-1.5">
                            <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-400 font-bold">
                              {c.total_visits} {c.total_visits === 1 ? 'visita' : 'visitas'}
                            </span>
                            {(c.no_show_count || 0) > 0 && (
                              <span className="px-2 py-1 rounded-lg bg-rose-500/15 text-rose-400 font-bold">
                                {c.no_show_count} falta(s)
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-zinc-400">{c.last_visit || '—'}</td>
                          <td className="py-3.5 px-4 text-right space-x-2">
                            <button
                              onClick={() => handleSendPromoWhatsApp(c)}
                              className="px-3.5 py-2 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold inline-flex items-center gap-1.5 hover:bg-emerald-500/30 transition"
                            >
                              <MessageCircle className="w-3.5 h-3.5" /> Enviar Mensagem
                            </button>
                            <button
                              onClick={() => handleDeleteClient(c.id)}
                              className="p-2 rounded-xl bg-zinc-900 text-rose-400 hover:bg-rose-500/20 transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ABA SERVIÇOS */}
      {activeTab === 'servicos' && isManager && modServicos && (
        <div className="bg-zinc-900/80 backdrop-blur border border-zinc-800 rounded-3xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="font-black text-base text-white flex items-center gap-2">
                <Scissors className="w-4 h-4 text-amber-400" /> Catálogo de Serviços
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Gerencie preços e tempos de atendimento exibidos na sua página exclusiva
              </p>
            </div>
            <button
              type="button"
              onClick={handleSeedDefaultServices}
              className="px-3.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 hover:border-amber-500/40 text-amber-400 text-xs font-bold transition"
            >
              + Restaurar Serviços Padrão
            </button>
          </div>

          <form onSubmit={handleAddService} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 mb-6">
            <input
              type="text"
              required
              placeholder="Nome do serviço (ex: Corte Navalhado)"
              value={srvName}
              onChange={(e) => setSrvName(e.target.value)}
              className="sm:col-span-2 px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:border-amber-500 focus:outline-none"
            />
            <input
              type="number"
              step="0.01"
              required
              placeholder="Preço (R$)"
              value={srvPrice}
              onChange={(e) => setSrvPrice(e.target.value)}
              className="px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:border-amber-500 focus:outline-none"
            />
            <div className="flex gap-2">
              <input
                type="number"
                placeholder="Min"
                value={srvDuration}
                onChange={(e) => setSrvDuration(e.target.value)}
                className="w-20 px-3 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
              />
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs flex items-center justify-center gap-1 transition"
              >
                <Plus className="w-4 h-4" /> Adicionar
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {services.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-zinc-950/90 border border-zinc-800/90"
              >
                <div>
                  <p className="font-bold text-sm text-white">{s.name}</p>
                  <p className="text-xs text-zinc-500 mt-0.5 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {s.duration} min
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {editingServiceId === s.id ? (
                    <>
                      <input
                        type="number"
                        step="0.01"
                        value={editPrice}
                        onChange={(e) => setEditPrice(e.target.value)}
                        className="w-24 px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-amber-500 text-xs text-white"
                      />
                      <button
                        onClick={() => handleSaveServicePrice(s.id)}
                        className="p-1.5 rounded-lg bg-emerald-500 text-zinc-950"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="text-sm font-black text-amber-400 mr-1">
                        R$ {Number(s.price).toFixed(2)}
                      </span>
                      <button
                        onClick={() => { setEditingServiceId(s.id); setEditPrice(s.price); }}
                        className="p-2 rounded-xl bg-zinc-900 text-zinc-400 hover:text-white transition"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteService(s.id)}
                        className="p-2 rounded-xl bg-zinc-900 text-rose-400 hover:bg-rose-500/20 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ABA BARBEIROS — CADASTRO, QUADRO SEMANAL DE TURNOS & EDIÇÃO */}
      {activeTab === 'barbeiros' && isManager && modBarbeiros && (
        <div className="space-y-6">
          {/* 1. CADASTRO NA PRÓPRIA TELA DE BARBEIROS */}
          <div className="bg-zinc-900/80 backdrop-blur border border-zinc-800 rounded-3xl p-6 space-y-5">
            <div>
              <h2 className="font-black text-base text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-amber-400" /> Equipe de Profissionais, Comissões & Escala Semanal
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Cadastre novos barbeiros diretamente aqui, defina comissões e organize os dias e turnos da semana
              </p>
            </div>

            <form
              onSubmit={handleAddBarber}
              className="p-4 rounded-2xl bg-zinc-950/70 border border-zinc-800 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="Nome do barbeiro"
                  value={barberName}
                  onChange={(e) => setBarberName(e.target.value)}
                  className="px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder="Especialidade (ex: Barbeiro Sênior)"
                  value={barberRole}
                  onChange={(e) => setBarberRole(e.target.value)}
                  className="px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                />
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    required
                    placeholder="Comissão Serviços (%)"
                    value={barberCommission}
                    onChange={(e) => setBarberCommission(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                  />
                  <span className="pointer-events-none absolute right-3 top-2.5 text-[10px] font-bold text-amber-400">
                    % Serv.
                  </span>
                </div>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    required
                    placeholder="Comissão Produtos (%)"
                    value={barberProductCommission}
                    onChange={(e) => setBarberProductCommission(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                  />
                  <span className="pointer-events-none absolute right-3 top-2.5 text-[10px] font-bold text-sky-400">
                    % Prod.
                  </span>
                </div>
                <button
                  type="submit"
                  disabled={barberAccountLoading}
                  className="py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-black text-xs flex items-center justify-center gap-1 transition"
                >
                  <Plus className="w-4 h-4" /> {barberAccountLoading ? 'Salvando...' : 'Cadastrar'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={createAccountOnAdd}
                    onChange={(e) => setCreateAccountOnAdd(e.target.checked)}
                    className="accent-amber-500"
                  />
                  Criar login próprio para este barbeiro
                </label>

                <button
                  type="button"
                  onClick={() => setShowScheduleOnAdd((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-400 hover:text-amber-300 transition"
                >
                  <CalendarClock className="w-3.5 h-3.5" />
                  {showScheduleOnAdd
                    ? 'Ocultar dias e turnos'
                    : 'Configurar dias e turnos no cadastro (opcional)'}
                </button>
              </div>

              {createAccountOnAdd && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <input
                    type="email"
                    required
                    placeholder="E-mail de acesso do barbeiro"
                    value={barberEmail}
                    onChange={(e) => setBarberEmail(e.target.value)}
                    className="px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Senha inicial (mín. 6 caracteres)"
                    value={barberPassword}
                    onChange={(e) => setBarberPassword(e.target.value)}
                    className="px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                  />
                </div>
              )}

              {showScheduleOnAdd && (
                <div className="pt-3 border-t border-zinc-800">
                  <BarberScheduleEditor
                    schedule={barberScheduleDraft}
                    onChange={setBarberScheduleDraft}
                    shop={tenant}
                  />
                </div>
              )}
            </form>
          </div>

          {/* 2. QUADRO SEMANAL DE DIAS E TURNOS DE TRABALHO */}
          {barbers.length > 0 && (
            <div className="bg-zinc-900/80 backdrop-blur border border-zinc-800 rounded-3xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-black text-base text-white flex items-center gap-2">
                    <CalendarClock className="w-4 h-4 text-amber-400" />
                    Quadro Semanal de Dias e Turnos de Trabalho
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Clique em qualquer célula ou barbeiro para editar turnos, horários e folgas
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'all', label: 'Todos Turnos' },
                    { id: 'integral', label: 'Integral' },
                    { id: 'manha', label: 'Manhã' },
                    { id: 'tarde', label: 'Tarde' },
                    { id: 'noite', label: 'Noite' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setScheduleShiftFilter(f.id)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition ${
                        scheduleShiftFilter === f.id
                          ? 'bg-amber-500 text-zinc-950 font-black'
                          : 'bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto border border-zinc-800 rounded-2xl">
                <table className="w-full text-left text-xs min-w-[820px]">
                  <thead className="bg-zinc-950 border-b border-zinc-800 text-zinc-400 uppercase text-[10px]">
                    <tr>
                      <th className="py-3 px-4">Profissional</th>
                      {WEEK_DAYS_OPTIONS.map((d) => (
                        <th key={d.id} className="py-3 px-2.5 text-center">
                          {d.label}
                        </th>
                      ))}
                      <th className="py-3 px-3 text-right">Escala</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/80 bg-zinc-950/60">
                    {barbers.map((b) => {
                      const schedule = normalizeBarberSchedule(b.work_schedule, tenant);
                      const workingDaysCount = WEEK_DAYS_OPTIONS.filter(
                        (d) => schedule[String(d.id)]?.enabled
                      ).length;

                      return (
                        <tr key={b.id} className="hover:bg-zinc-900/50 transition">
                          <td className="py-3 px-4">
                            <p className="font-bold text-white">{b.name}</p>
                            <p className="text-[10px] text-zinc-500">
                              {workingDaysCount} dia(s)/sem • {b.active === false ? 'Bloqueado' : 'Ativo'}
                            </p>
                          </td>

                          {WEEK_DAYS_OPTIONS.map((d) => {
                            const cfg = schedule[String(d.id)];
                            const preset = BARBER_SHIFT_PRESETS[cfg.shift] || BARBER_SHIFT_PRESETS.custom;
                            const dimmed =
                              scheduleShiftFilter !== 'all' &&
                              (!cfg.enabled || cfg.shift !== scheduleShiftFilter);

                            return (
                              <td key={d.id} className="py-2.5 px-2 text-center">
                                <button
                                  type="button"
                                  onClick={() => openEditBarberModal(b)}
                                  className={`w-full p-2 rounded-xl border text-center transition hover:border-amber-500/60 ${
                                    dimmed ? 'opacity-30' : ''
                                  } ${
                                    cfg.enabled
                                      ? 'bg-zinc-900/90 border-zinc-800'
                                      : 'bg-zinc-950/50 border-zinc-900'
                                  }`}
                                >
                                  {cfg.enabled ? (
                                    <>
                                      <span
                                        className={`inline-block px-2 py-0.5 rounded-md border text-[10px] font-black ${preset.badgeClass}`}
                                      >
                                        {preset.label}
                                      </span>
                                      <p className="text-[10px] font-bold text-zinc-200 mt-1">
                                        {cfg.start}–{cfg.end}
                                      </p>
                                      {cfg.break_start && cfg.break_end && (
                                        <p className="text-[9px] text-zinc-500">
                                          Int. {cfg.break_start}–{cfg.break_end}
                                        </p>
                                      )}
                                    </>
                                  ) : (
                                    <span className="inline-block px-2 py-1 rounded-md bg-zinc-900 text-zinc-500 text-[10px] font-bold">
                                      Folga
                                    </span>
                                  )}
                                </button>
                              </td>
                            );
                          })}

                          <td className="py-3 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => openEditBarberModal(b)}
                              className="px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 hover:border-amber-500/50 text-amber-400 text-[11px] font-bold inline-flex items-center gap-1"
                            >
                              <Edit3 className="w-3 h-3" /> Editar
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. CARDS DA EQUIPE (EDIÇÃO, COMISSÕES E ACESSOS) */}
          <div className="bg-zinc-900/80 backdrop-blur border border-zinc-800 rounded-3xl p-6">
            {barbers.length === 0 ? (
              <p className="text-sm text-zinc-400 py-8 text-center border border-dashed border-zinc-800 rounded-2xl">
                Nenhum barbeiro cadastrado ainda. Use o formulário acima para adicionar o primeiro profissional.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {barbers.map((b) => {
                  const initials = b.name
                    .split(' ')
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase();
                  const isBlocked = b.active === false;
                  const hasLogin = Boolean(b.user_id);
                  const schedule = normalizeBarberSchedule(b.work_schedule, tenant);
                  const activeDaysLabels = WEEK_DAYS_OPTIONS.filter(
                    (d) => schedule[String(d.id)]?.enabled
                  ).map((d) => d.label);

                  return (
                    <div
                      key={b.id}
                      className={`p-4 rounded-2xl bg-zinc-950/90 border space-y-3 ${
                        isBlocked ? 'border-rose-500/35 opacity-80' : 'border-zinc-800/90'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3.5">
                          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-zinc-950 font-black text-sm flex items-center justify-center shrink-0">
                            {initials}
                          </div>
                          <div>
                            <p className="font-bold text-sm text-white">{b.name}</p>
                            <p className="text-xs text-zinc-400">{b.role_title || 'Barbeiro'}</p>
                            {b.email && <p className="text-[11px] text-zinc-500 mt-0.5">{b.email}</p>}
                            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                              <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-400 text-[11px] font-bold">
                                Serviços: {Number(b.commission_percent ?? 0)}%
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-400 text-[11px] font-bold">
                                Produtos: {Number(b.product_commission_percent ?? 0)}%
                              </span>
                              {hasLogin ? (
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                    isBlocked
                                      ? 'bg-rose-500/15 text-rose-400'
                                      : 'bg-emerald-500/15 text-emerald-400'
                                  }`}
                                >
                                  {isBlocked ? 'Bloqueado' : 'Acesso Ativo'}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-md bg-zinc-800 text-zinc-400 text-[11px] font-bold">
                                  Sem Login
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-zinc-400 mt-1.5">
                              Dias:{' '}
                              <strong className="text-zinc-200">
                                {activeDaysLabels.length > 0 ? activeDaysLabels.join(', ') : 'Nenhum dia ativo'}
                              </strong>
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-800/80">
                        <button
                          type="button"
                          onClick={() => openEditBarberModal(b)}
                          className="px-3 py-1.5 rounded-xl bg-zinc-900 text-zinc-200 border border-zinc-700 hover:border-amber-500/50 text-[11px] font-bold inline-flex items-center gap-1.5 transition"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-amber-400" /> Editar / Turnos
                        </button>

                        {!hasLogin ? (
                          <button
                            type="button"
                            onClick={() => {
                              setAccessModalBarber(b);
                              setAccessEmail(b.email || '');
                              setAccessPassword('');
                            }}
                            className="px-3 py-1.5 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30 hover:bg-amber-500/25 text-[11px] font-bold inline-flex items-center gap-1.5 transition"
                          >
                            <UserPlus className="w-3.5 h-3.5" /> Criar Acesso
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setResetPwdBarber(b);
                              setResetPwdValue('');
                            }}
                            className="px-3 py-1.5 rounded-xl bg-zinc-900 text-zinc-200 border border-zinc-700 hover:border-amber-500/40 text-[11px] font-bold inline-flex items-center gap-1.5 transition"
                          >
                            <Key className="w-3.5 h-3.5 text-amber-400" /> Redefinir Senha
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={barberAccountLoading}
                          onClick={() => handleToggleBarberAccount(b)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 transition ${
                            isBlocked
                              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25'
                              : 'bg-rose-500/15 text-rose-400 border border-rose-500/30 hover:bg-rose-500/25'
                          }`}
                        >
                          {isBlocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                          {isBlocked ? 'Reativar' : 'Bloquear'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ABA FINANCEIRO */}
      {activeTab === 'financeiro' && isManager && modFinanceiro && (
        <div className="space-y-6">
          {/* Cabeçalho do Financeiro Mensal com Exportações */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-zinc-900/80 backdrop-blur border border-zinc-800 rounded-3xl p-5">
            <div>
              <h2 className="font-black text-base text-white flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-amber-400" /> Fechamento e Rendimento Mensal
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Visão executiva de receitas, fluxo de caixa por barbeiro, comissões e despesas
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-zinc-400">Competência:</span>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-3.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-bold text-white focus:border-amber-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleExportMonthlyFinancePdf}
                className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs flex items-center gap-1.5 shadow-lg shadow-amber-500/20 transition"
              >
                <FileText className="w-3.5 h-3.5" /> Exportar DRE PDF
              </button>
              <button
                type="button"
                onClick={handleExportMonthlyCashFlowPdf}
                className="px-3.5 py-2 rounded-xl bg-zinc-950 border border-amber-500/40 hover:bg-amber-500/15 text-amber-400 font-black text-xs flex items-center gap-1.5 transition"
              >
                <Printer className="w-3.5 h-3.5" /> Fluxo Mensal PDF
              </button>
              <button
                type="button"
                onClick={handleExportMonthlyCashFlowCsv}
                className="px-3.5 py-2 rounded-xl bg-zinc-950 border border-emerald-500/40 hover:bg-emerald-500/15 text-emerald-400 font-black text-xs flex items-center gap-1.5 transition"
              >
                <ArrowDownCircle className="w-3.5 h-3.5" /> Exportar CSV
              </button>
            </div>
          </div>

          {/* ================= COMPARATIVO FINANCEIRO VISUAL (UPGRADE) ================= */}
          <div className="bg-gradient-to-br from-zinc-900/95 via-zinc-900/85 to-zinc-950 backdrop-blur border border-zinc-800 rounded-3xl p-6 space-y-6 shadow-2xl relative overflow-hidden">
            <div className="pointer-events-none absolute -right-16 -top-16 w-56 h-56 rounded-full bg-amber-500/10 blur-3xl" />

            <div className="flex flex-wrap items-center justify-between gap-3 relative z-10">
              <div>
                <h3 className="font-black text-sm uppercase tracking-wider text-white flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-amber-400" />
                  Comparativo Financeiro ({selectedMonth})
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Distribuição do faturamento bruto entre repasses, custos e margem líquida da casa
                </p>
              </div>
              <span
                className={`px-3.5 py-1.5 rounded-full text-xs font-black border ${
                  netProfit >= 0
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                    : 'bg-rose-500/15 border-rose-500/35 text-rose-400'
                }`}
              >
                Margem Líquida: {profitMarginPct.toFixed(1)}%
              </span>
            </div>

            {/* 4 Cards Executivos */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 relative z-10">
              <div className="p-4 rounded-2xl bg-zinc-950/90 border border-amber-500/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase text-amber-400">Faturamento Bruto</span>
                  <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 text-[10px] font-black">100%</span>
                </div>
                <p className="text-2xl font-black text-white">R$ {grossRevenue.toFixed(2)}</p>
                <div className="w-full h-1.5 rounded-full bg-zinc-900 overflow-hidden flex">
                  <div
                    className="h-full bg-amber-400"
                    style={{ width: `${servicesSharePct}%` }}
                    title={`Serviços: R$ ${servicesRevenue.toFixed(2)}`}
                  />
                  <div
                    className="h-full bg-sky-400"
                    style={{ width: `${productsSharePct}%` }}
                    title={`Produtos: R$ ${productsRevenue.toFixed(2)}`}
                  />
                </div>
                <p className="text-[11px] text-zinc-400">
                  Serv. <strong className="text-zinc-200">R$ {servicesRevenue.toFixed(0)}</strong> • Prod.{' '}
                  <strong className="text-sky-400">R$ {productsRevenue.toFixed(0)}</strong>
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-zinc-950/90 border border-orange-500/25 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase text-orange-400">Comissões Equipe</span>
                  <span className="px-2 py-0.5 rounded-md bg-orange-500/15 text-orange-300 text-[10px] font-black">
                    {commissionsSharePct.toFixed(1)}%
                  </span>
                </div>
                <p className="text-2xl font-black text-orange-300">R$ {totalCommissions.toFixed(2)}</p>
                <div className="w-full h-1.5 rounded-full bg-zinc-900 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-500 transition-all duration-500"
                    style={{ width: `${Math.min(100, commissionsSharePct)}%` }}
                  />
                </div>
                <p className="text-[11px] text-zinc-500">
                  {barberCommissions.length} profissional(is) na equipe
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-zinc-950/90 border border-rose-500/25 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase text-rose-400">Despesas Operacionais</span>
                  <span className="px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-300 text-[10px] font-black">
                    {expensesSharePct.toFixed(1)}%
                  </span>
                </div>
                <p className="text-2xl font-black text-rose-400">R$ {totalExpenses.toFixed(2)}</p>
                <div className="w-full h-1.5 rounded-full bg-zinc-900 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-rose-600 to-rose-400 transition-all duration-500"
                    style={{ width: `${Math.min(100, expensesSharePct)}%` }}
                  />
                </div>
                <p className="text-[11px] text-zinc-500">
                  {monthExpenses.length} despesa(s) lançada(s) no mês
                </p>
              </div>

              <div
                className={`p-4 rounded-2xl bg-zinc-950/90 border space-y-2 ${
                  netProfit >= 0 ? 'border-emerald-500/35' : 'border-rose-500/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[11px] font-bold uppercase ${
                      netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    Rendimento Líquido
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                      netProfit >= 0
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-rose-500/15 text-rose-300'
                    }`}
                  >
                    {profitMarginPct.toFixed(1)}%
                  </span>
                </div>
                <p
                  className={`text-2xl font-black ${
                    netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  R$ {netProfit.toFixed(2)}
                </p>
                <div className="w-full h-1.5 rounded-full bg-zinc-900 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      netProfit >= 0
                        ? 'bg-gradient-to-r from-emerald-500 to-emerald-300'
                        : 'bg-rose-500'
                    }`}
                    style={{ width: `${Math.min(100, Math.abs(profitMarginPct))}%` }}
                  />
                </div>
                <p className="text-[11px] text-zinc-500">
                  {netProfit >= 0 ? 'resultado positivo da barbearia' : 'custos superam receita no mês'}
                </p>
              </div>
            </div>

            {/* Barra Composta de Destino de Cada R$ 1,00 Faturado */}
            <div className="p-4 rounded-2xl bg-zinc-950/90 border border-zinc-800/90 space-y-3 relative z-10">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-black text-zinc-200">
                  Para onde foi o Faturamento Bruto
                </span>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
                  <span className="inline-flex items-center gap-1.5 text-orange-300">
                    <span className="w-2.5 h-2.5 rounded-sm bg-orange-500" />
                    Comissões ({commissionsSharePct.toFixed(1)}%)
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-rose-400">
                    <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
                    Despesas ({expensesSharePct.toFixed(1)}%)
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-emerald-400">
                    <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400" />
                    Lucro Líquido ({netSharePct.toFixed(1)}%)
                  </span>
                </div>
              </div>

              <div className="w-full h-4 rounded-full bg-zinc-900 overflow-hidden flex border border-zinc-800">
                {grossRevenue > 0 ? (
                  <>
                    <div
                      className="h-full bg-gradient-to-r from-amber-500 to-orange-500 transition-all duration-500"
                      style={{ width: `${Math.min(100, commissionsSharePct)}%` }}
                      title={`Comissões: R$ ${totalCommissions.toFixed(2)}`}
                    />
                    <div
                      className="h-full bg-gradient-to-r from-rose-600 to-rose-400 transition-all duration-500"
                      style={{ width: `${Math.min(100, expensesSharePct)}%` }}
                      title={`Despesas: R$ ${totalExpenses.toFixed(2)}`}
                    />
                    {netProfit > 0 && (
                      <div
                        className="h-full bg-gradient-to-r from-emerald-500 to-emerald-300 transition-all duration-500"
                        style={{ width: `${Math.min(100, netSharePct)}%` }}
                        title={`Lucro Líquido: R$ ${netProfit.toFixed(2)}`}
                      />
                    )}
                  </>
                ) : (
                  <div className="w-full h-full bg-zinc-900" />
                )}
              </div>

              {/* Comparativo Horizontal com Projeção da Agenda */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-zinc-900">
                <div className="flex items-center justify-between text-xs bg-zinc-900/70 rounded-xl px-3.5 py-2.5 border border-zinc-800/80">
                  <span className="text-zinc-400">Agenda futura prevista no mês</span>
                  <span className="font-black text-amber-400">
                    + R$ {projectedRevenue.toFixed(2)}{' '}
                    <span className="text-[10px] font-semibold text-zinc-500">
                      ({monthScheduledApts.length} agend.)
                    </span>
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs bg-zinc-900/70 rounded-xl px-3.5 py-2.5 border border-zinc-800/80">
                  <span className="text-zinc-400">Potencial total do mês (Realizado + Previsto)</span>
                  <span className="font-black text-white">
                    R$ {(grossRevenue + projectedRevenue).toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* ================= FLUXO DE CAIXA MENSAL POR BARBEIRO ================= */}
          {modFluxoCaixa && (
            <div className="bg-zinc-900/80 backdrop-blur border border-zinc-800 rounded-3xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-black text-sm text-white flex items-center gap-2">
                    <Wallet className="w-4 h-4 text-amber-400" />
                    Fluxo de Caixa Mensal por Barbeiro ({selectedMonth})
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Consolidado de todos os turnos abertos/fechados no mês com entradas por pagamento, comissão e conferência de gaveta
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportMonthlyCashFlowPdf}
                    className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-400 hover:bg-amber-500/25 text-xs font-black inline-flex items-center gap-1.5 transition"
                  >
                    <Printer className="w-3.5 h-3.5" /> Exportar PDF Mensal
                  </button>
                  <button
                    type="button"
                    onClick={handleExportMonthlyCashFlowCsv}
                    className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 hover:bg-emerald-500/25 text-xs font-black inline-flex items-center gap-1.5 transition"
                  >
                    <ArrowDownCircle className="w-3.5 h-3.5" /> CSV
                  </button>
                </div>
              </div>

              {/* Resumo Rápido do Caixa Mensal */}
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="p-3.5 rounded-2xl bg-zinc-950/90 border border-zinc-800">
                  <p className="text-[11px] text-zinc-400">Movimentado no Caixa</p>
                  <p className="text-lg font-black text-white mt-0.5">
                    R$ {monthlyCashFlowTotals.totalSales.toFixed(2)}
                  </p>
                  <p className="text-[10px] text-zinc-500">
                    {monthlyCashFlowTotals.sessionsCount} turno(s) • {monthlyCashFlowTotals.movementsCount} lanç.
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-zinc-950/90 border border-zinc-800">
                  <p className="text-[11px] text-emerald-400">Pix / Cartão / Dinheiro</p>
                  <p className="text-xs font-black text-white mt-1.5 leading-snug">
                    Pix R$ {monthlyCashFlowTotals.totalPix.toFixed(0)} • Cart. R$ {monthlyCashFlowTotals.totalCard.toFixed(0)}
                  </p>
                  <p className="text-[11px] text-amber-400 font-bold mt-0.5">
                    Espécie: R$ {monthlyCashFlowTotals.totalCash.toFixed(2)}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-zinc-950/90 border border-zinc-800">
                  <p className="text-[11px] text-zinc-400">Suprimentos / Sangrias</p>
                  <p className="text-xs font-black text-emerald-400 mt-1">
                    + R$ {monthlyCashFlowTotals.totalSuprimentos.toFixed(2)}
                  </p>
                  <p className="text-xs font-black text-rose-400">
                    - R$ {monthlyCashFlowTotals.totalSangrias.toFixed(2)}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-zinc-950/90 border border-amber-500/25">
                  <p className="text-[11px] text-amber-400">Comissões no Caixa</p>
                  <p className="text-lg font-black text-amber-300 mt-0.5">
                    R$ {monthlyCashFlowTotals.barberCommission.toFixed(2)}
                  </p>
                  <p className="text-[10px] text-zinc-500">serviços + produtos no turno</p>
                </div>

                <div className="p-3.5 rounded-2xl bg-zinc-950/90 border border-emerald-500/30">
                  <p className="text-[11px] text-emerald-400">Líquido Casa (Caixa)</p>
                  <p className="text-lg font-black text-emerald-400 mt-0.5">
                    R$ {monthlyCashFlowTotals.houseNet.toFixed(2)}
                  </p>
                  <p className="text-[10px] text-zinc-500">
                    Gavetas:{' '}
                    {monthlyCashFlowTotals.cashDifference === 0
                      ? 'Batidas (R$ 0,00)'
                      : `${monthlyCashFlowTotals.cashDifference > 0 ? '+' : ''}R$ ${monthlyCashFlowTotals.cashDifference.toFixed(2)}`}
                  </p>
                </div>
              </div>

              {/* Comparativo Visual de Participação no Caixa por Barbeiro */}
              {monthlyBarberCashFlow.length > 0 && monthlyCashFlowTotals.totalSales > 0 && (
                <div className="p-4 rounded-2xl bg-zinc-950/80 border border-zinc-800 space-y-2.5">
                  <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400">
                    Ranking de Fluxo de Caixa por Barbeiro
                  </p>
                  {monthlyBarberCashFlow.map((b) => {
                    const share =
                      monthlyCashFlowTotals.totalSales > 0
                        ? (b.totalSales / monthlyCashFlowTotals.totalSales) * 100
                        : 0;
                    return (
                      <div key={b.id} className="space-y-1">
                        <div className="flex flex-wrap justify-between gap-2 text-xs">
                          <span className="font-bold text-white">
                            {b.name}{' '}
                            <span className="text-[11px] font-normal text-zinc-500">
                              ({b.sessionsCount} turno{b.sessionsCount === 1 ? '' : 's'})
                            </span>
                          </span>
                          <span className="text-zinc-300">
                            <strong className="text-amber-400">R$ {b.totalSales.toFixed(2)}</strong>{' '}
                            <span className="text-zinc-500">({share.toFixed(1)}%)</span> • Casa:{' '}
                            <strong className="text-emerald-400">R$ {b.houseNet.toFixed(2)}</strong>
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-zinc-900 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-emerald-400 transition-all duration-500"
                            style={{ width: `${Math.min(100, (b.totalSales / maxBarberCashSales) * 100)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Tabela Detalhada por Barbeiro */}
              {monthlyBarberCashFlow.length === 0 ? (
                <p className="text-xs text-zinc-500 py-6 text-center border border-dashed border-zinc-800 rounded-2xl">
                  Nenhum barbeiro cadastrado para consolidar fluxo de caixa.
                </p>
              ) : (
                <div className="overflow-x-auto border border-zinc-800 rounded-2xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-zinc-950 border-b border-zinc-800 text-zinc-400 uppercase text-[10px]">
                      <tr>
                        <th className="py-3 px-4">Barbeiro</th>
                        <th className="py-3 px-3 text-right">Turnos</th>
                        <th className="py-3 px-3 text-right">Pix</th>
                        <th className="py-3 px-3 text-right">Cartão</th>
                        <th className="py-3 px-3 text-right">Dinheiro</th>
                        <th className="py-3 px-3 text-right">Supr. / Sangr.</th>
                        <th className="py-3 px-3 text-right">Total Caixa</th>
                        <th className="py-3 px-3 text-right">Comissão</th>
                        <th className="py-3 px-3 text-right">Líquido Casa</th>
                        <th className="py-3 px-4 text-right">Dif. Gaveta</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/80 bg-zinc-950/60">
                      {monthlyBarberCashFlow.map((b) => (
                        <tr key={b.id} className="hover:bg-zinc-900/50">
                          <td className="py-3 px-4">
                            <p className="font-bold text-white">{b.name}</p>
                            <p className="text-[10px] text-zinc-500">
                              Serv. R$ {b.totalServices.toFixed(0)} • Prod. R$ {b.totalProducts.toFixed(0)}
                            </p>
                          </td>
                          <td className="py-3 px-3 text-right text-zinc-300 whitespace-nowrap">
                            <span className="font-bold text-white">{b.sessionsCount}</span>
                            {b.openSessionsCount > 0 && (
                              <span className="ml-1 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[9px] font-black">
                                {b.openSessionsCount} ab.
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right text-emerald-400 whitespace-nowrap">
                            R$ {b.totalPix.toFixed(2)}
                          </td>
                          <td className="py-3 px-3 text-right text-sky-400 whitespace-nowrap">
                            R$ {b.totalCard.toFixed(2)}
                          </td>
                          <td className="py-3 px-3 text-right text-amber-300 whitespace-nowrap">
                            R$ {b.totalCash.toFixed(2)}
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <span className="text-emerald-400">+{b.totalSuprimentos.toFixed(0)}</span>
                            <span className="text-zinc-600"> / </span>
                            <span className="text-rose-400">-{b.totalSangrias.toFixed(0)}</span>
                          </td>
                          <td className="py-3 px-3 text-right font-black text-white whitespace-nowrap">
                            R$ {b.totalSales.toFixed(2)}
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-amber-400 whitespace-nowrap">
                            R$ {b.barberCommission.toFixed(2)}
                          </td>
                          <td className="py-3 px-3 text-right font-black text-emerald-400 whitespace-nowrap">
                            R$ {b.houseNet.toFixed(2)}
                          </td>
                          <td className="py-3 px-4 text-right font-black whitespace-nowrap">
                            {b.closedSessionsCount === 0 ? (
                              <span className="text-zinc-500">—</span>
                            ) : b.cashDifference === 0 ? (
                              <span className="text-emerald-400">Batido</span>
                            ) : b.cashDifference > 0 ? (
                              <span className="text-sky-400">+R$ {b.cashDifference.toFixed(2)}</span>
                            ) : (
                              <span className="text-rose-400">-R$ {Math.abs(b.cashDifference).toFixed(2)}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-zinc-950 border-t-2 border-zinc-800 text-xs font-black">
                      <tr>
                        <td className="py-3 px-4 text-white">TOTAL DO MÊS</td>
                        <td className="py-3 px-3 text-right text-white">{monthlyCashFlowTotals.sessionsCount}</td>
                        <td className="py-3 px-3 text-right text-emerald-400 whitespace-nowrap">
                          R$ {monthlyCashFlowTotals.totalPix.toFixed(2)}
                        </td>
                        <td className="py-3 px-3 text-right text-sky-400 whitespace-nowrap">
                          R$ {monthlyCashFlowTotals.totalCard.toFixed(2)}
                        </td>
                        <td className="py-3 px-3 text-right text-amber-300 whitespace-nowrap">
                          R$ {monthlyCashFlowTotals.totalCash.toFixed(2)}
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <span className="text-emerald-400">+{monthlyCashFlowTotals.totalSuprimentos.toFixed(0)}</span>
                          <span className="text-zinc-600"> / </span>
                          <span className="text-rose-400">-{monthlyCashFlowTotals.totalSangrias.toFixed(0)}</span>
                        </td>
                        <td className="py-3 px-3 text-right text-white whitespace-nowrap">
                          R$ {monthlyCashFlowTotals.totalSales.toFixed(2)}
                        </td>
                        <td className="py-3 px-3 text-right text-amber-400 whitespace-nowrap">
                          R$ {monthlyCashFlowTotals.barberCommission.toFixed(2)}
                        </td>
                        <td className="py-3 px-3 text-right text-emerald-400 whitespace-nowrap">
                          R$ {monthlyCashFlowTotals.houseNet.toFixed(2)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {monthlyCashFlowTotals.closedSessionsCount === 0 ? (
                            <span className="text-zinc-500">—</span>
                          ) : monthlyCashFlowTotals.cashDifference === 0 ? (
                            <span className="text-emerald-400">Batido</span>
                          ) : monthlyCashFlowTotals.cashDifference > 0 ? (
                            <span className="text-sky-400">+R$ {monthlyCashFlowTotals.cashDifference.toFixed(2)}</span>
                          ) : (
                            <span className="text-rose-400">-R$ {Math.abs(monthlyCashFlowTotals.cashDifference).toFixed(2)}</span>
                          )}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Faturamento por Forma de Pagamento */}
          <div className="bg-zinc-900/80 backdrop-blur border border-zinc-800 rounded-3xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-sm text-white">
                  Faturamento por Forma de Pagamento ({selectedMonth})
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {monthCompletedApts.length} agenda • {monthPdvServices.length} serviço(s) PDV • {monthSalesWithPayment.length} produto(s) PDV
                </p>
              </div>
              <span className="px-3 py-1.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-bold text-zinc-200">
                Total rastreado: <strong className="text-amber-400">R$ {paymentTrackedTotal.toFixed(2)}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {paymentCards.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.key}
                    className={`p-4 rounded-2xl bg-zinc-950/80 border ${item.border} space-y-3`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${item.iconBg}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className={`text-xs font-bold ${item.text}`}>{item.label}</span>
                      </div>
                      <span className={`px-2 py-0.5 rounded-lg text-[11px] font-bold ${item.badge}`}>
                        {item.percent}%
                      </span>
                    </div>

                    <p className="text-2xl font-black text-white">
                      R$ {item.total.toFixed(2)}
                    </p>

                    <div className="w-full h-1.5 rounded-full bg-zinc-900 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${item.bar} transition-all duration-500`}
                        style={{ width: `${item.percent}%` }}
                      />
                    </div>

                    <p className="text-[11px] text-zinc-500">
                      {item.count} {item.count === 1 ? 'lançamento registrado' : 'lançamentos registrados'}
                    </p>
                  </div>
                );
              })}
            </div>

            {(paymentBreakdown.other.count > 0 || untrackedProductsRevenue > 0) && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-zinc-800/80 text-[11px] text-zinc-400">
                {paymentBreakdown.other.count > 0 && (
                  <span>
                    Outros / não informado:{' '}
                    <strong className="text-zinc-200">R$ {paymentBreakdown.other.total.toFixed(2)}</strong> (
                    {paymentBreakdown.other.count} lanç.)
                  </span>
                )}
                {untrackedProductsRevenue > 0 && (
                  <span>
                    Vendas avulsas de estoque (sem forma registrada):{' '}
                    <strong className="text-zinc-200">R$ {untrackedProductsRevenue.toFixed(2)}</strong>
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-zinc-900/80 backdrop-blur border border-zinc-800 rounded-3xl p-6">
              <h3 className="font-bold text-sm text-white mb-4">Comissões por Barbeiro</h3>
              {barberCommissions.length === 0 ? (
                <p className="text-xs text-zinc-400">Nenhum barbeiro cadastrado.</p>
              ) : (
                <div className="space-y-2.5 text-xs">
                  {barberCommissions.map((b) => (
                    <div key={b.id} className="flex justify-between items-center p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800">
                      <div>
                        <p className="font-bold text-white">{b.name} ({b.commission_percent}%)</p>
                        <p className="text-zinc-500 mt-0.5">
                          {b.count} serviço(s){b.productSalesCount > 0 ? ` + ${b.productSalesCount} prod.` : ''} • Gerou R$ {b.totalGenerated.toFixed(2)}
                        </p>
                      </div>
                      <span className="font-black text-amber-400 text-sm">R$ {b.commissionDue.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-zinc-900/80 backdrop-blur border border-zinc-800 rounded-3xl p-6">
              <h3 className="font-bold text-sm text-white mb-4">Custos e Despesas do Mês</h3>
              <form onSubmit={handleAddExpense} className="flex flex-wrap gap-2 mb-4">
                <input
                  type="text"
                  required
                  placeholder="Descrição (ex: Aluguel, Energia, Lâminas)"
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  className="flex-1 min-w-[160px] px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                />
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="Valor R$"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  className="w-28 px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                />
                <button type="submit" className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs">
                  Lançar
                </button>
              </form>

              <div className="space-y-2 text-xs">
                {monthExpenses.map((e) => (
                  <div key={e.id} className="flex justify-between items-center p-3 rounded-2xl bg-zinc-950 border border-zinc-800">
                    <span className="text-zinc-200 font-semibold">{e.description}</span>
                    <div className="flex items-center gap-2.5">
                      <span className="text-rose-400 font-bold">- R$ {Number(e.amount).toFixed(2)}</span>
                      <button onClick={() => handleDeleteExpense(e.id)} className="text-zinc-500 hover:text-rose-400">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ABA ESTOQUE */}
      {activeTab === 'estoque' && isManager && modEstoque && (
        <div className="bg-zinc-900/80 backdrop-blur border border-zinc-800 rounded-3xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="font-black text-base text-white flex items-center gap-2">
                <Package className="w-4 h-4 text-amber-400" /> Estoque de Produtos para Venda
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                {totalStockItems} itens físicos • Potencial em prateleira: R$ {totalStockValue.toFixed(2)}
              </p>
            </div>
          </div>

          <form onSubmit={handleAddProduct} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 mb-6">
            <input
              type="text"
              required
              placeholder="Produto (ex: Pomada Matte)"
              value={prodName}
              onChange={(e) => setProdName(e.target.value)}
              className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
            />
            <input
              type="number"
              step="0.01"
              placeholder="Custo (R$)"
              value={prodCost}
              onChange={(e) => setProdCost(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
            />
            <input
              type="number"
              step="0.01"
              required
              placeholder="Venda (R$)"
              value={prodPrice}
              onChange={(e) => setProdPrice(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
            />
            <div className="flex gap-2">
              <input
                type="number"
                required
                placeholder="Qtd"
                value={prodQty}
                onChange={(e) => setProdQty(e.target.value)}
                className="w-20 px-3 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
              />
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs flex items-center justify-center gap-1"
              >
                <Plus className="w-4 h-4" /> Salvar
              </button>
            </div>
          </form>

          <div className="overflow-x-auto border border-zinc-800 rounded-2xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-950 border-b border-zinc-800 text-zinc-400 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3.5 px-4">Produto</th>
                  <th className="py-3.5 px-4">Custo / Venda</th>
                  <th className="py-3.5 px-4">Saldo</th>
                  <th className="py-3.5 px-4 text-right">Venda Balcão</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80 bg-zinc-950/60">
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3.5 px-4">
                      <p className="font-bold text-white text-sm">{p.name}</p>
                      {p.stock_qty <= p.min_stock && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-amber-400 mt-0.5">
                          <AlertTriangle className="w-3 h-3" /> Estoque baixo
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="text-zinc-500">Custo: R$ {Number(p.cost_price).toFixed(2)}</p>
                      <p className="text-amber-400 font-bold">Venda: R$ {Number(p.sale_price).toFixed(2)}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="inline-flex items-center gap-2 bg-zinc-900 border border-zinc-800 rounded-xl px-2.5 py-1">
                        <button
                          onClick={() => handleAdjustStock(p, -1)}
                          className="px-1.5 text-zinc-400 hover:text-white font-bold"
                        >
                          -
                        </button>
                        <span className="font-black text-white min-w-[20px] text-center">{p.stock_qty}</span>
                        <button
                          onClick={() => handleAdjustStock(p, 1)}
                          className="px-1.5 text-zinc-400 hover:text-white font-bold"
                        >
                          +
                        </button>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-2">
                      <button
                        onClick={() => handleSellProduct(p)}
                        disabled={p.stock_qty <= 0}
                        className="px-3.5 py-2 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold inline-flex items-center gap-1.5 disabled:opacity-40 hover:bg-emerald-500/30 transition"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" /> Vender 1 un.
                      </button>
                      <button
                        onClick={() => handleDeleteProduct(p.id)}
                        className="p-2 rounded-xl bg-zinc-900 text-rose-400 hover:bg-rose-500/20 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL ABRIR SESSÃO DE CAIXA */}
      {showOpenSessionModal && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateCashSession}
            className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-black text-base text-white flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-amber-400" /> Abrir Sessão de Caixa
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">Defina barbeiro, turno e fundo de troco inicial</p>
              </div>
              <button
                type="button"
                onClick={() => setShowOpenSessionModal(false)}
                className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">Barbeiro</label>
              {isBarber ? (
                <div className="px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm font-bold text-amber-400">
                  {currentBarber?.name || profile?.full_name}
                </div>
              ) : (
                <select
                  required
                  value={openSessionBarberId}
                  onChange={(e) => setOpenSessionBarberId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                >
                  {availableBarbersForOpen.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">Turno</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {CASH_SHIFT_OPTIONS.map((sh) => (
                  <button
                    key={sh.id}
                    type="button"
                    onClick={() => setOpenSessionShift(sh.id)}
                    className={`py-2 rounded-xl text-xs font-black border transition ${
                      openSessionShift === sh.id
                        ? 'bg-amber-500 text-zinc-950 border-amber-400'
                        : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-zinc-700'
                    }`}
                  >
                    {sh.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">
                Fundo de Troco na Gaveta (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={openSessionFloat}
                onChange={(e) => setOpenSessionFloat(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowOpenSessionModal(false)}
                className="px-4 py-2.5 rounded-xl bg-zinc-800 text-xs font-bold text-zinc-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={cashActionLoading}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-black"
              >
                {cashActionLoading ? 'Abrindo...' : 'Confirmar Abertura'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL FECHAMENTO DE SESSÃO COM CONFERÊNCIA DE GAVETA */}
      {closingSession && (() => {
        const sum = computeSessionSummary(closingSession);
        const brb = barbers.find((b) => b.id === closingSession.barber_id);
        const countedNum = Number(closingCountedCash) || 0;
        const diff = Number((countedNum - sum.expectedCash).toFixed(2));
        return (
          <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm overflow-y-auto flex items-center justify-center p-4">
            <form
              onSubmit={handleConfirmCloseSession}
              className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-3xl p-6 space-y-4 shadow-2xl my-8"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-black text-base text-white flex items-center gap-2">
                    <Lock className="w-4 h-4 text-rose-400" /> Fechar Sessão — {brb?.name || 'Barbeiro'}
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Turno: {getCashShiftLabel(closingSession.shift_label)} • Confira o dinheiro físico na gaveta
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setClosingSession(null)}
                  className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800"
                >
                  <XCircle className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800">
                  <span className="text-zinc-500 block">Total Serviços + Produtos</span>
                  <strong className="text-white text-sm">R$ {sum.totalSales.toFixed(2)}</strong>
                </div>
                <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800">
                  <span className="text-zinc-500 block">Comissão do Barbeiro</span>
                  <strong className="text-amber-400 text-sm">R$ {sum.barberCommissionTotal.toFixed(2)}</strong>
                </div>
                <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800">
                  <span className="text-zinc-500 block">Pix / Cartão</span>
                  <strong className="text-zinc-200">R$ {sum.totalPix.toFixed(2)} / R$ {sum.totalCard.toFixed(2)}</strong>
                </div>
                <div className="p-3 rounded-xl bg-zinc-950 border border-amber-500/40">
                  <span className="text-amber-400 block font-bold">Dinheiro Esperado na Gaveta</span>
                  <strong className="text-amber-300 text-sm">R$ {sum.expectedCash.toFixed(2)}</strong>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">
                  Dinheiro Contado na Gaveta (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={closingCountedCash}
                  onChange={(e) => setClosingCountedCash(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm font-black text-white"
                />
                <div className="mt-2">
                  {diff === 0 ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 text-xs font-black">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Caixa Batido (Diferença R$ 0,00)
                    </span>
                  ) : diff > 0 ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-sky-500/15 text-sky-400 text-xs font-black">
                      Sobra de Caixa: +R$ {diff.toFixed(2)}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-rose-500/15 text-rose-400 text-xs font-black">
                      <AlertTriangle className="w-3.5 h-3.5" /> Falta no Caixa: -R$ {Math.abs(diff).toFixed(2)}
                    </span>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">
                  Observações do Fechamento (Opcional)
                </label>
                <textarea
                  rows={2}
                  value={closingNotes}
                  onChange={(e) => setClosingNotes(e.target.value)}
                  placeholder="Ex: Troco conferido e entregue ao caixa central"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setClosingSession(null)}
                  className="px-4 py-2.5 rounded-xl bg-zinc-800 text-xs font-bold text-zinc-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={cashActionLoading}
                  className="px-5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-zinc-950 text-xs font-black"
                >
                  {cashActionLoading ? 'Fechando...' : 'Confirmar Fechamento'}
                </button>
              </div>
            </form>
          </div>
        );
      })()}

      {/* MODAL EDITAR BARBEIRO, COMISSÕES & QUADRO SEMANAL */}
      {editingBarber && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm overflow-y-auto flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEditBarber}
            className="w-full max-w-2xl bg-zinc-900 border border-zinc-800 rounded-3xl p-6 space-y-5 shadow-2xl my-8"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-black text-base text-white flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-amber-400" /> Editar Barbeiro & Turnos Semanais
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Atualize dados cadastrais, comissões e os dias/turnos de trabalho
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingBarber(null)}
                className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">
                  Nome do Barbeiro
                </label>
                <input
                  type="text"
                  required
                  value={editBarberName}
                  onChange={(e) => setEditBarberName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">
                  Especialidade / Cargo
                </label>
                <input
                  type="text"
                  value={editBarberRole}
                  onChange={(e) => setEditBarberRole(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">
                  Comissão Serviços (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  required
                  value={editBarberCommission}
                  onChange={(e) => setEditBarberCommission(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-zinc-400 uppercase mb-1">
                  Comissão Produtos (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  required
                  value={editBarberProdCommission}
                  onChange={(e) => setEditBarberProdCommission(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-zinc-800">
              <BarberScheduleEditor
                schedule={editBarberSchedule}
                onChange={setEditBarberSchedule}
                shop={tenant}
              />
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setEditingBarber(null)}
                className="flex-1 py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs transition"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={barberAccountLoading}
                className="flex-1 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-black text-xs transition"
              >
                {barberAccountLoading ? 'Salvando...' : 'Salvar Alterações'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL CRIAR ACESSO PARA BARBEIRO EXISTENTE */}
      {accessModalBarber && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleLinkBarberAccount}
            className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <h3 className="font-black text-base text-white">Criar Login — {accessModalBarber.name}</h3>
            <input
              type="email"
              required
              placeholder="E-mail do barbeiro"
              value={accessEmail}
              onChange={(e) => setAccessEmail(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="Senha inicial (mín. 6 caracteres)"
              value={accessPassword}
              onChange={(e) => setAccessPassword(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAccessModalBarber(null)}
                className="px-4 py-2 rounded-xl bg-zinc-800 text-xs font-bold text-zinc-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={barberAccountLoading}
                className="px-4 py-2 rounded-xl bg-amber-500 text-zinc-950 text-xs font-black"
              >
                {barberAccountLoading ? 'Criando...' : 'Criar Acesso'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL REDEFINIR SENHA DO BARBEIRO */}
      {resetPwdBarber && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleResetBarberPassword}
            className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <h3 className="font-black text-base text-white">Redefinir Senha — {resetPwdBarber.name}</h3>
            <input
              type="password"
              required
              minLength={6}
              placeholder="Nova senha (mín. 6 caracteres)"
              value={resetPwdValue}
              onChange={(e) => setResetPwdValue(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResetPwdBarber(null)}
                className="px-4 py-2 rounded-xl bg-zinc-800 text-xs font-bold text-zinc-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={barberAccountLoading}
                className="px-4 py-2 rounded-xl bg-amber-500 text-zinc-950 text-xs font-black"
              >
                {barberAccountLoading ? 'Salvando...' : 'Atualizar Senha'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL CRIAÇÃO MANUAL DE AGENDAMENTO (DONO & SUPERADMIN) */}
      {showManualBookingModal && (
        <ManualBookingModal
          tenant={tenant}
          clients={clients}
          services={services}
          barbers={modBarbeiros ? activeBarbers : []}
          products={modEstoque ? products : []}
          appointments={appointments}
          onClose={() => setShowManualBookingModal(false)}
          onCreated={() => {
            setShowManualBookingModal(false);
            onRefresh();
          }}
          notify={notify}
        />
      )}

      {/* MODAL EDITAR / REMARCAR AGENDAMENTO (DONO & SUPERADMIN) */}
      {editingApt && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm overflow-y-auto flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-3xl p-6 shadow-2xl my-8">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-black text-base text-white flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-amber-400" /> Editar / Remarcar Horário
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Cliente: <strong className="text-zinc-200">{editingApt.client_name}</strong> ({editingApt.client_phone})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingApt(null)}
                className="p-1.5 text-zinc-400 hover:text-white"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAppointmentEdit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-zinc-400 mb-1">Data</label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-bold text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-zinc-400 mb-1">
                    Horário (mesmo dia ou encaixe)
                  </label>
                  <input
                    type="time"
                    required
                    value={editTime}
                    onChange={(e) => setEditTime(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-bold text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-zinc-400 mb-1.5">
                  Horários rápidos para {editDate} (ocupados ficam riscados)
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  {(getShopSlotsForDate(tenant, editDate).length > 0
                    ? getShopSlotsForDate(tenant, editDate)
                    : getShopSlotsForDate({ ...tenant, working_days: [0, 1, 2, 3, 4, 5, 6] }, editDate)
                  ).map((slot) => {
                    const isTaken = bookedTimesForEdit.includes(slot);
                    const isSelected = editTime === slot;
                    return (
                      <button
                        key={slot}
                        type="button"
                        disabled={isTaken}
                        onClick={() => setEditTime(slot)}
                        className={`py-2 rounded-xl text-xs font-bold border transition ${
                          isSelected
                            ? 'bg-amber-500 text-zinc-950 border-amber-400 font-black'
                            : isTaken
                            ? 'bg-zinc-950/40 text-zinc-600 border-zinc-900 line-through cursor-not-allowed'
                            : 'bg-zinc-950 text-zinc-200 border-zinc-800 hover:border-amber-500/50'
                        }`}
                      >
                        {slot}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-zinc-400 mb-1">Serviço</label>
                  <select
                    value={editServiceId}
                    onChange={(e) => setEditServiceId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:border-amber-500 focus:outline-none"
                  >
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} — R$ {Number(s.price).toFixed(2)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-zinc-400 mb-1">Barbeiro</label>
                  <select
                    value={editBarberId}
                    onChange={(e) => setEditBarberId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:border-amber-500 focus:outline-none"
                  >
                    <option value="">Qualquer profissional</option>
                    {barbers.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-zinc-400 mb-1.5">
                  Forma de Pagamento
                </label>
                <PaymentMethodSelector value={editPaymentMethod} onChange={setEditPaymentMethod} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => handleNotifyRescheduleWhatsApp(editingApt, editDate, editTime)}
                  className="px-3.5 py-2.5 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-xs font-bold hover:bg-emerald-500/25 inline-flex items-center gap-1.5 transition"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> Avisar Novo Horário
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingApt(null)}
                    className="px-4 py-2.5 rounded-xl bg-zinc-800 text-zinc-300 text-xs font-bold hover:bg-zinc-700 transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="px-4 py-2.5 rounded-xl bg-amber-500 text-zinc-950 text-xs font-black hover:bg-amber-400 disabled:opacity-50 transition"
                  >
                    {savingEdit ? 'Salvando...' : 'Salvar Novo Horário'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL FILA DE DISPARO EM MASSA NO WHATSAPP */}
      {bulkQueue.length > 0 && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm overflow-y-auto flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-zinc-900 border border-zinc-800 rounded-3xl p-6 shadow-2xl my-8 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="font-black text-base text-white flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-amber-400" /> Fila de Disparo em Massa ({bulkSentIds.length}/{bulkQueue.length})
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Clique em <strong>Enviar para o Próximo</strong> ou envie cliente por cliente com o texto já personalizado.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkQueue([])}
                className="p-1.5 text-zinc-400 hover:text-white"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-zinc-950 border border-zinc-800">
              <div className="text-xs text-zinc-300">
                Progresso:{' '}
                <strong className="text-emerald-400">{bulkSentIds.length}</strong> enviado(s) de{' '}
                <strong className="text-white">{bulkQueue.length}</strong>
              </div>
              <button
                type="button"
                onClick={handleSendNextInQueue}
                disabled={bulkSentIds.length >= bulkQueue.length}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-zinc-950 text-xs font-black inline-flex items-center gap-1.5 transition"
              >
                <Send className="w-3.5 h-3.5" />
                {bulkSentIds.length >= bulkQueue.length ? 'Todos Enviados ✓' : 'Enviar para o Próximo'}
              </button>
            </div>

            <div className="overflow-y-auto space-y-2 pr-1 flex-1">
              {bulkQueue.map((client) => {
                const isSent = bulkSentIds.includes(client.id);
                return (
                  <div
                    key={client.id}
                    className={`flex items-center justify-between gap-3 p-3 rounded-2xl border transition ${
                      isSent
                        ? 'bg-emerald-500/10 border-emerald-500/30'
                        : 'bg-zinc-950 border-zinc-800'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-bold text-white">{client.name}</p>
                      <p className="text-xs text-zinc-400">{client.phone}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSendBulkQueueItem(client)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition ${
                        isSent
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                      }`}
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> {isSent ? 'Reenviar ✓' : 'Enviar'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODAL IDENTIDADE VISUAL, CONTATO & HORÁRIOS DE FUNCIONAMENTO */}
      {showBrandModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm overflow-y-auto flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-3xl p-6 shadow-2xl my-8">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-black text-base text-white">Configurações, Marca e Horários</h3>
              <button onClick={() => setShowBrandModal(false)} className="p-1.5 text-zinc-400 hover:text-white">
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBrandIdentity} className="space-y-4">
              <div className="flex items-center gap-4 p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800">
                {brandLogoUrl ? (
                  <img src={brandLogoUrl} alt="Prévia" className="w-14 h-14 rounded-xl object-cover border border-amber-500/40" />
                ) : (
                  <div className="w-14 h-14 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
                    <Scissors className="w-6 h-6" />
                  </div>
                )}
                <div className="flex-1">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs transition">
                    {uploadingLogo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    <span>{uploadingLogo ? 'Enviando...' : 'Enviar Imagem da Logo'}</span>
                    <input type="file" accept="image/*" onChange={handleUploadLogoFile} className="hidden" />
                  </label>
                  <p className="text-[11px] text-zinc-500 mt-1">PNG, JPG ou WebP (quadrada)</p>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-zinc-400 mb-1">Nome da Barbearia</label>
                <input
                  type="text"
                  required
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-zinc-400 mb-1">Link Exclusivo (/b/...)</label>
                <input
                  type="text"
                  required
                  value={brandSlug}
                  onChange={(e) => setBrandSlug(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-zinc-400 mb-1">Nome do Proprietário</label>
                  <input
                    type="text"
                    value={brandOwnerName}
                    onChange={(e) => setBrandOwnerName(e.target.value)}
                    placeholder="Ex: João Silva"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-zinc-400 mb-1">WhatsApp da Barbearia</label>
                  <input
                    type="text"
                    value={brandOwnerPhone}
                    onChange={(e) => setBrandOwnerPhone(e.target.value)}
                    placeholder="(82) 99999-0000"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-zinc-400 mb-1">
                  Prazo Mínimo para o Cliente Cancelar pelo Site
                </label>
                <select
                  value={minCancelHours}
                  onChange={(e) => setMinCancelHours(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white"
                >
                  <option value="0">Livre (pode cancelar a qualquer momento)</option>
                  <option value="1">Até 1 hora antes do corte</option>
                  <option value="2">Até 2 horas antes do corte (Recomendado)</option>
                  <option value="4">Até 4 horas antes do corte</option>
                  <option value="6">Até 6 horas antes do corte</option>
                  <option value="24">Até 24 horas antes do corte</option>
                </select>
              </div>

              {/* DIAS E HORÁRIOS DE FUNCIONAMENTO */}
              <div className="pt-3 border-t border-zinc-800 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-bold uppercase text-amber-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" /> Funcionamento e Horários
                  </label>
                  <span className="text-[10px] text-zinc-400">
                    {
                      getShopSlotsForDate(
                        {
                          working_days: [0, 1, 2, 3, 4, 5, 6],
                          open_time: openTime,
                          close_time: closeTime,
                          lunch_start: lunchStart || null,
                          lunch_end: lunchEnd || null,
                          slot_interval: Number(slotInterval) || 40,
                        },
                        null
                      ).length
                    }{' '}
                    horários/dia
                  </span>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-zinc-400 mb-1.5">
                    Dias da Semana Abertos
                  </label>
                  <div className="grid grid-cols-7 gap-1.5">
                    {WEEK_DAYS_OPTIONS.map((d) => {
                      const active = workingDays.includes(d.id);
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() =>
                            setWorkingDays((prev) =>
                              prev.includes(d.id) ? prev.filter((x) => x !== d.id) : [...prev, d.id]
                            )
                          }
                          className={`py-2 rounded-xl text-xs font-black border transition ${
                            active
                              ? 'bg-amber-500 border-amber-400 text-zinc-950'
                              : 'bg-zinc-950 border-zinc-800 text-zinc-500 hover:text-zinc-300'
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-zinc-400 mb-1">Abertura</label>
                    <input
                      type="time"
                      required
                      value={openTime}
                      onChange={(e) => setOpenTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-zinc-400 mb-1">Fechamento</label>
                    <input
                      type="time"
                      required
                      value={closeTime}
                      onChange={(e) => setCloseTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-zinc-400 mb-1">Início Pausa</label>
                    <input
                      type="time"
                      value={lunchStart}
                      onChange={(e) => setLunchStart(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-zinc-400 mb-1">Fim Pausa</label>
                    <input
                      type="time"
                      value={lunchEnd}
                      onChange={(e) => setLunchEnd(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-zinc-400 mb-1">Intervalo</label>
                    <select
                      value={slotInterval}
                      onChange={(e) => setSlotInterval(e.target.value)}
                      className="w-full px-2 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                    >
                      <option value="15">15 min</option>
                      <option value="20">20 min</option>
                      <option value="30">30 min</option>
                      <option value="40">40 min</option>
                      <option value="45">45 min</option>
                      <option value="60">60 min</option>
                    </select>
                  </div>
                </div>
                <p className="text-[10px] text-zinc-500">
                  Deixe Início/Fim Pausa vazios caso a barbearia não feche para almoço.
                </p>
              </div>

              <button
                type="submit"
                disabled={uploadingLogo}
                className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-sm transition"
              >
                Salvar Configurações
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   5. MODAL DE CRIAÇÃO MANUAL DE AGENDAMENTO (PAINEL DO DONO)
   ============================================================================ */
function ManualBookingModal({
  tenant,
  clients,
  services,
  barbers,
  products,
  appointments,
  onClose,
  onCreated,
  notify,
}) {
  const todayStr = getLocalDateString();

  const [selectedClientId, setSelectedClientId] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [serviceId, setServiceId] = useState(services[0]?.id || '');
  const [barberId, setBarberId] = useState('');
  const [date, setDate] = useState(todayStr);
  const [time, setTime] = useState('');
  const [selectedProducts, setSelectedProducts] = useState({});
  const [paymentMethod, setPaymentMethod] = useState('pix');
  const [saving, setSaving] = useState(false);

  const handleSelectExistingClient = (id) => {
    setSelectedClientId(id);
    if (!id) return;
    const found = clients.find((c) => c.id === id);
    if (found) {
      setClientName(found.name || '');
      setClientPhone(found.phone || '');
    }
  };

  const handleProductQtyChange = (productId, nextQty) => {
    setSelectedProducts((prev) => {
      const updated = { ...prev };
      if (nextQty <= 0) delete updated[productId];
      else updated[productId] = nextQty;
      return updated;
    });
  };

  const selectedService = services.find((s) => s.id === serviceId);
  const chosenProductsList = Object.entries(selectedProducts)
    .map(([prodId, qty]) => {
      const prod = products.find((p) => p.id === prodId);
      if (!prod || qty <= 0) return null;
      return {
        product_id: prod.id,
        name: prod.name,
        quantity: qty,
        unit_price: Number(prod.sale_price || 0),
        subtotal: Number(prod.sale_price || 0) * qty,
      };
    })
    .filter(Boolean);

  const servicesSubtotal = Number(selectedService?.price || 0);
  const productsSubtotal = chosenProductsList.reduce((acc, item) => acc + item.subtotal, 0);
  const finalTotal = servicesSubtotal + productsSubtotal;

  const bookedTimes = getBookedTimesForCapacity({
    appointments,
    barbers,
    date,
    selectedBarberId: barberId,
  });

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!serviceId || !date || !time || !clientName.trim() || !clientPhone.trim()) return;
    setSaving(true);

    const cleanName = clientName.trim();
    const cleanPhone = clientPhone.trim();
    const phoneDigits = normalizePhoneForMatch(cleanPhone);

    const { error } = await supabase.from('appointments').insert({
      tenant_id: tenant.id,
      service_id: serviceId,
      barber_id: barberId || null,
      client_name: cleanName,
      client_phone: cleanPhone,
      date,
      time,
      price_snapshot: finalTotal,
      payment_method: paymentMethod,
      selected_products: chosenProductsList,
      status: 'scheduled',
    });

    if (error) {
      setSaving(false);
      notify('Erro ao criar agendamento: ' + error.message);
      return;
    }

    if (phoneDigits) {
      const { data: existingClient } = await supabase
        .from('clients')
        .select('id, total_visits')
        .eq('tenant_id', tenant.id)
        .eq('phone_clean', phoneDigits)
        .maybeSingle();

      if (existingClient) {
        await supabase
          .from('clients')
          .update({
            name: cleanName,
            phone: cleanPhone,
            total_visits: (existingClient.total_visits || 0) + 1,
            last_visit: date,
          })
          .eq('id', existingClient.id);
      } else {
        await supabase.from('clients').insert({
          tenant_id: tenant.id,
          name: cleanName,
          phone: cleanPhone,
          phone_clean: phoneDigits,
          total_visits: 1,
          last_visit: date,
        });
      }
    }

    if (chosenProductsList.length > 0) {
      for (const item of chosenProductsList) {
        const originalProd = products.find((p) => p.id === item.product_id);
        if (originalProd) {
          await supabase
            .from('products')
            .update({ stock_qty: Math.max(0, Number(originalProd.stock_qty) - item.quantity) })
            .eq('id', item.product_id);
        }
        await supabase.from('product_sales').insert({
          tenant_id: tenant.id,
          product_id: item.product_id,
          product_name: item.name,
          quantity: item.quantity,
          unit_price: item.unit_price,
          total_amount: item.subtotal,
          sold_at: date,
        });
      }
    }

    setSaving(false);
    notify(`Agendamento criado para ${cleanName} às ${time}!`);
    onCreated();
  };

  return (
    <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm overflow-y-auto flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-zinc-900 border border-zinc-800 rounded-3xl p-6 shadow-2xl my-8">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="font-black text-base text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-amber-400" /> Novo Agendamento Manual
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Cadastre um horário pelo balcão ou WhatsApp com produtos extras e forma de pagamento
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-zinc-400 hover:text-white">
            <XCircle className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleCreate} className="space-y-5">
          {/* Cliente: selecionar cadastrado ou digitar */}
          <div className="p-4 rounded-2xl bg-zinc-950/80 border border-zinc-800 space-y-3">
            <div>
              <label className="block text-[11px] font-bold uppercase text-zinc-400 mb-1">
                Cliente Cadastrado (Opcional)
              </label>
              <select
                value={selectedClientId}
                onChange={(e) => handleSelectExistingClient(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white focus:border-amber-500 focus:outline-none"
              >
                <option value="">-- Novo cliente / Digitar manualmente --</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold uppercase text-zinc-400 mb-1">Nome do Cliente</label>
                <input
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Nome completo"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-zinc-400 mb-1">WhatsApp</label>
                <input
                  type="text"
                  required
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="(82) 99999-9999"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Serviço e Barbeiro */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase text-zinc-400 mb-1">Serviço</label>
              <select
                required
                value={serviceId}
                onChange={(e) => setServiceId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:border-amber-500 focus:outline-none"
              >
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — R$ {Number(s.price).toFixed(2)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-zinc-400 mb-1">Barbeiro</label>
              <select
                value={barberId}
                onChange={(e) => { setBarberId(e.target.value); setTime(''); }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:border-amber-500 focus:outline-none"
              >
                <option value="">Sem preferência / Equipe</option>
                {barbers.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Data e Horário */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-[11px] font-bold uppercase text-zinc-400">Data e Horário</label>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => { setDate(e.target.value); setTime(''); }}
                  className="px-3.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-bold text-white focus:border-amber-500 focus:outline-none"
                />
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  title="Ou digite um horário de encaixe manual"
                  className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-bold text-white focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>

            {getShopSlotsForDate(tenant, date).length === 0 ? (
              <div className="p-3 rounded-xl bg-zinc-950/80 border border-amber-500/30 text-xs text-amber-400">
                Dia configurado como fechado. Se quiser fazer um encaixe excepcional, informe o horário no campo acima.
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {getShopSlotsForDate(tenant, date).map((slot) => {
                  const isTaken = bookedTimes.includes(slot);
                  const isSelected = time === slot;
                  return (
                    <button
                      key={slot}
                      type="button"
                      disabled={isTaken}
                      onClick={() => setTime(slot)}
                      className={`py-2 rounded-xl text-xs font-bold border transition ${
                        isTaken
                          ? 'bg-zinc-950/40 border-zinc-900 text-zinc-600 line-through cursor-not-allowed'
                          : isSelected
                          ? 'bg-amber-500 border-amber-400 text-zinc-950 font-black'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-200 hover:border-amber-500/50'
                      }`}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Reaproveitando os mesmos componentes de Produtos e Pagamento */}
          {isModuleEnabled(tenant, 'estoque') && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-[11px] font-bold uppercase text-zinc-400">
                Produtos Extras (Opcional)
              </label>
              {productsSubtotal > 0 && (
                <span className="text-xs font-black text-amber-400">
                  + R$ {productsSubtotal.toFixed(2)}
                </span>
              )}
            </div>
            <ProductSelectorBlock
              products={products}
              selectedProducts={selectedProducts}
              onChangeQty={handleProductQtyChange}
            />
          </div>
          )}

          <div>
            <label className="block text-[11px] font-bold uppercase text-zinc-400 mb-2">
              Forma de Pagamento
            </label>
            <PaymentMethodSelector value={paymentMethod} onChange={setPaymentMethod} />
          </div>

          {/* Resumo Final */}
          <div className="p-4 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-zinc-400">Subtotal Serviços</span>
              <span className="font-bold text-white">R$ {servicesSubtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Subtotal Produtos</span>
              <span className="font-bold text-white">R$ {productsSubtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-zinc-400">Forma de pagamento</span>
              <PaymentMethodBadge method={paymentMethod} />
            </div>
            <div className="pt-2 border-t border-zinc-800 flex justify-between items-center">
              <span className="font-black text-zinc-200">Total Final</span>
              <span className="text-base font-black text-amber-400">R$ {finalTotal.toFixed(2)}</span>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-3 rounded-xl bg-zinc-800 text-zinc-300 text-xs font-bold hover:bg-zinc-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || !serviceId || !time}
              className="px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 text-xs font-black transition"
            >
              {saving ? 'Salvando...' : 'Confirmar Agendamento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
