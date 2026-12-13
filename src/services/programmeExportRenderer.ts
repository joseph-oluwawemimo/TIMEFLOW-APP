import { EventModel } from '../types';
import { brandIcon } from '../assets/branding';
import { formatDurationHuman } from '../utils/timeFormatters';
import { buildProgrammeExportRows, ProgrammeExportRow } from './programmeExportData';
import { createImagePdf } from './imagePdfWriter';

const WIDTH = 1240, HEIGHT = 1754, MARGIN = 72, TABLE_BOTTOM = 1550;
const FONT = '"Segoe UI", Arial, sans-serif';

function wrap(context: CanvasRenderingContext2D, text: string, width: number): string[] {
  const words = text.split(/\s+/).filter(Boolean), lines: string[] = []; let current = '';
  for (const word of words) {
    if (context.measureText(word).width > width) {
      if (current) { lines.push(current); current = ''; }
      let fragment = '';
      for (const character of word) {
        if (context.measureText(fragment + character).width > width && fragment) { lines.push(fragment); fragment = ''; }
        fragment += character;
      }
      current = fragment;
    } else if (current && context.measureText(`${current} ${word}`).width > width) {
      lines.push(current); current = word;
    } else current = current ? `${current} ${word}` : word;
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}
async function loadLogo(): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image(); image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The TIMEFLOW logo could not load for programme export.'));
    image.src = brandIcon;
  });
}
export async function renderProgrammePages(event: EventModel, startTime = ''): Promise<HTMLCanvasElement[]> {
  const rows = buildProgrammeExportRows(event, startTime), logo = await loadLogo();
  const pages: HTMLCanvasElement[] = [];
  let canvas!: HTMLCanvasElement;
  let context!: CanvasRenderingContext2D;
  let y = 0, bodyStart = 0;
  const total = rows.reduce((sum, row) => sum + row.durationSeconds, 0);
  const createPage = () => {
    canvas = document.createElement('canvas'); canvas.width = WIDTH; canvas.height = HEIGHT;
    const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('Programme image export is unavailable in this browser.');
    context = ctx; pages.push(canvas);
    context.fillStyle = '#FFFFFF'; context.fillRect(0, 0, WIDTH, HEIGHT);
    context.font = `800 48px ${FONT}`;
    const title = wrap(context, event.name || 'Event programme', 910);
    if (title.length > 3) throw new Error('Shorten the event title so it fits the programme header.');
    const headerHeight = Math.max(256, 230 + (title.length - 1) * 55);
    context.fillStyle = '#061C49'; context.fillRect(0, 0, WIDTH, headerHeight);
    context.fillStyle = '#FFD044'; context.fillRect(0, headerHeight, WIDTH, 7);
    context.drawImage(logo, MARGIN, 58, 86, 86);
    context.fillStyle = '#84B7FF'; context.font = `700 17px ${FONT}`; context.fillText('TIMEFLOW  /  ORDER OF PROGRAMME', 182, 82);
    context.fillStyle = '#FFFFFF'; context.font = `800 48px ${FONT}`; title.forEach((line, index) => context.fillText(line, 182, 142 + index * 55));
    context.font = `500 24px ${FONT}`; context.fillStyle = '#D4E4FF';
    const date = new Date(`${event.date}T12:00:00`);
    const dateLabel = Number.isNaN(date.getTime()) ? event.date : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    context.fillText(dateLabel, MARGIN, headerHeight - 28);
    context.textAlign = 'right'; context.fillText(`Total  ${formatDurationHuman(total)}`, WIDTH - MARGIN, headerHeight - 28); context.textAlign = 'left';
    context.fillStyle = '#64748B'; context.font = `500 21px ${FONT}`;
    context.fillText(startTime ? `Programme starts at ${startTime}. Times are planned allocations.` : 'Times are offsets from the programme start.', MARGIN, headerHeight + 60);
    if (event.programmeVersionLabel) { context.fillStyle = '#174EA6'; context.font = `700 19px ${FONT}`; context.fillText(event.programmeVersionLabel.slice(0, 110), MARGIN, headerHeight + 91); }
    const tableHeader = headerHeight + (event.programmeVersionLabel ? 125 : 96);
    context.fillStyle = '#EDF3FF'; context.fillRect(MARGIN, tableHeader, WIDTH - MARGIN * 2, 52);
    context.font = `700 18px ${FONT}`; context.fillStyle = '#174EA6';
    context.fillText('#', 87, tableHeader + 33); context.fillText(startTime ? 'START' : 'FROM START', 134, tableHeader + 33);
    context.fillText('ACTIVITY', 303, tableHeader + 33); context.fillText('PERSON IN CHARGE', 772, tableHeader + 33); context.fillText('DURATION', 1044, tableHeader + 33);
    bodyStart = tableHeader + 52; y = bodyStart;
  };
  const measureRow = (row: ProgrammeExportRow) => {
    context.font = `700 28px ${FONT}`; const names = wrap(context, row.name, 435);
    context.font = `500 25px ${FONT}`; const people = wrap(context, row.personInCharge || '-', 240);
    context.font = `700 18px ${FONT}`; const groups = row.parentNames.length ? wrap(context, `SUB-SEGMENT OF ${row.parentNames.join(' / ')}`, 405) : [];
    context.font = `600 21px ${FONT}`; const starts = wrap(context, row.startLabel, 148);
    const height = Math.max(90, 40 + Math.max(names.length * 34 + groups.length * 24 + (row.isTransition ? 24 : 0), people.length * 32, starts.length * 27));
    return { names, people, groups, starts, height };
  };
  createPage();
  for (const row of rows) {
    let layout = measureRow(row);
    if (layout.height > TABLE_BOTTOM - bodyStart) throw new Error(`Activity "${row.name}" has too much text for a page. Shorten its name or person-in-charge field.`);
    if (y + layout.height > TABLE_BOTTOM) { createPage(); layout = measureRow(row); }
    context.fillStyle = row.number % 2 ? '#FFFFFF' : '#F7F9FE'; context.fillRect(MARGIN, y, WIDTH - MARGIN * 2, layout.height);
    context.strokeStyle = '#E5EAF3'; context.beginPath(); context.moveTo(MARGIN, y + layout.height); context.lineTo(WIDTH - MARGIN, y + layout.height); context.stroke();
    context.font = `700 23px ${FONT}`; context.fillStyle = '#94A3B8'; context.fillText(String(row.number).padStart(2, '0'), 86, y + 40);
    context.fillStyle = '#174EA6'; context.font = `600 21px ${FONT}`; layout.starts.forEach((line, index) => context.fillText(line, 134, y + 40 + index * 27));
    if (row.parentNames.length) { context.fillStyle = '#EAF2FF'; context.fillRect(293, y + 5, 452, layout.height - 10); context.fillStyle = '#174EA6'; context.fillRect(293, y + 5, 5, layout.height - 10); }
    context.fillStyle = '#10203A'; context.font = `700 28px ${FONT}`;
    if (row.parentNames.length) { context.fillStyle = '#174EA6'; context.fillText('↳', 306, y + 40); }
    context.fillStyle = '#10203A'; layout.names.forEach((line, index) => context.fillText(line, row.parentNames.length ? 340 : 303, y + 40 + index * 34));
    context.fillStyle = '#174EA6'; context.font = `700 18px ${FONT}`;
    let groupY = y + 40 + layout.names.length * 34;
    layout.groups.forEach(line => { context.fillText(line, row.parentNames.length ? 340 : 303, groupY); groupY += 24; });
    if (row.isTransition) { context.fillStyle = '#174EA6'; context.font = `700 16px ${FONT}`; context.fillText('TRANSITION', 303, groupY); }
    context.fillStyle = '#334155'; context.font = `500 25px ${FONT}`; layout.people.forEach((line, index) => context.fillText(line, 772, y + 40 + index * 32));
    context.fillStyle = '#10203A'; context.font = `600 25px ${FONT}`; context.fillText(row.durationLabel, 1044, y + 40);
    y += layout.height;
  }
  pages.forEach((page, index) => {
    const ctx = page.getContext('2d')!;
    ctx.strokeStyle = '#CBD5E1'; ctx.beginPath(); ctx.moveTo(MARGIN, 1614); ctx.lineTo(WIDTH - MARGIN, 1614); ctx.stroke();
    ctx.fillStyle = '#64748B'; ctx.font = `600 19px ${FONT}`; ctx.fillText('TIMEFLOW  ·  CONTROL THE FLOW OF TIME', MARGIN, 1661);
    ctx.textAlign = 'right'; ctx.fillText(`Page ${index + 1} of ${pages.length}`, WIDTH - MARGIN, 1661); ctx.textAlign = 'left';
    ctx.font = `400 18px ${FONT}`; ctx.fillText('Please keep to your allocated time. Thank you.', MARGIN, 1697);
  });
  return pages;
}
export function programmePdf(pages: HTMLCanvasElement[]): Blob {
  const jpegPages = pages.map(canvas => {
    const encoded = canvas.toDataURL('image/jpeg', 0.97).split(',')[1];
    const binary = atob(encoded), bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
    return { bytes, width: canvas.width, height: canvas.height };
  });
  const pdfBytes = createImagePdf(jpegPages), buffer = new ArrayBuffer(pdfBytes.byteLength);
  new Uint8Array(buffer).set(pdfBytes);
  return new Blob([buffer], { type: 'application/pdf' });
}
export async function programmePng(page: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => page.toBlob(blob => blob ? resolve(blob) : reject(new Error('Programme image could not be encoded.')), 'image/png'));
}
export function downloadProgramme(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
