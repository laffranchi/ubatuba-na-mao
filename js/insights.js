// "Antes de ir" notes computed from data already loaded. Pure: nothing is stated unless it holds.
import { isRainy, needsDryDay } from './planner.js';
import { fmtDur, toHHMM, toMin } from './util.js';

export const HOT_C = 30;
export const LONG_MIN = 240;

/**
 * @param place catalogue entry
 * @param visit {weather, start, end} of the scheduled visit (minutes), or null when not scheduled
 * @returns {{level:'warn'|'info', icon:string, text:string}[]}
 */
export function insightsFor(place, visit = null) {
  const out = [];
  const add = (level, icon, text) => out.push({ level, icon, text });
  const w = visit?.weather;
  const forecast = w?.kind === 'forecast';
  const exposed = needsDryDay(place) || place.category === 'cachoeira';
  const storm = forecast && w.code >= 95;
  if (w && (storm || isRainy(w))) {
    let text = storm ? 'Previsão de tempestade neste dia.'
      : forecast ? 'Chance alta de chuva neste dia.'
        : `Historicamente chove bastante nesta data (média de ${w.rainMm} mm). Não é previsão.`;
    if (place.category === 'trilha' || place.access === 'trilha') text += ' Trilha fica escorregadia: considere outro dia.';
    else if (place.category === 'cachoeira') text += ' Cachoeira pode encher de repente: não entre com o rio cheio ou turvo.';
    else if (place.access === 'barco') text += ' Passeios de barco podem ser cancelados: confirme antes.';
    add(exposed || storm ? 'warn' : 'info', storm ? 'storm' : 'rain', text);
  }
  const sunset = w?.sunset ? toMin(w.sunset) : null;
  if (Number.isFinite(sunset) && !place.indoor && Number.isFinite(visit.end) && visit.end > sunset) {
    add('warn', 'sunrise', `O sol se põe ${forecast ? 'às' : 'por volta das'} ${w.sunset} e a visita vai até ${toHHMM(visit.end)}.`);
  }
  if (w && !place.indoor && w.tmax >= HOT_C) {
    add('info', 'thermometer', `${forecast ? 'Calor: máxima de' : 'Costuma fazer calor: média das máximas de'} ${Math.round(w.tmax)}°. Leve água e protetor solar.`);
  }
  if (place.durationMin >= LONG_MIN) add('info', 'clock', `Programa longo (cerca de ${fmtDur(place.durationMin)}): leve água e lanche.`);
  return out;
}
