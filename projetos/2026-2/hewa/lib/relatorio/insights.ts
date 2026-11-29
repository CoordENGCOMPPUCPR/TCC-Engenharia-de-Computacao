import type {
  ReportAlertEpisode,
  ReportCollaboratorMetric,
  ReportInsight,
  ReportSectorAccumulator,
} from '@/types/relatorios'
import { average, round } from './metricas'

export function createInsights(
  collaborators: ReportCollaboratorMetric[],
  sectors: Map<string, ReportSectorAccumulator>,
  alertEpisodes: ReportAlertEpisode[],
  totalReadings: number,
): ReportInsight[] {
  if (totalReadings === 0) {
    return [
      {
        id: 'sem-dados',
        title: 'Sem leituras no período',
        description:
          'Não há telemetria suficiente para gerar recomendações preventivas neste recorte.',
        tone: 'neutral',
      },
    ]
  }

  const insights: ReportInsight[] = []
  const criticalCollaborators = collaborators.filter((item) => item.criticalReadings > 0)
  const attentionCollaborators = collaborators.filter(
    (item) => item.attentionReadings > 0 && item.criticalReadings === 0,
  )

  if (criticalCollaborators.length > 0) {
    const criticalEpisodes = alertEpisodes.filter((episode) => episode.highestLevel === 2)
    insights.push({
      id: 'eventos-criticos',
      title: `${criticalEpisodes.length} episódio(s) crítico(s) no período`,
      description: `${criticalCollaborators.length} colaborador(es) apresentaram ao menos uma ocorrência crítica. Priorize a revisão dos episódios detalhados neste relatório.`,
      tone: 'critical',
    })
  } else if (attentionCollaborators.length > 0) {
    insights.push({
      id: 'eventos-atencao',
      title: `${attentionCollaborators.length} colaborador(es) exigem acompanhamento`,
      description:
        'Revise os períodos de atenção e considere pausas preventivas nos horários de maior exposição térmica.',
      tone: 'attention',
    })
  } else {
    insights.push({
      id: 'periodo-seguro',
      title: 'Período sem alertas térmicos',
      description:
        'Os registros permaneceram dentro da condição normal. Mantenha a rotina de monitoramento e as medidas preventivas atuais.',
      tone: 'positive',
    })
  }

  const hottestSector = [...sectors.entries()]
    .filter(([, data]) => data.validEnvironmentReadings > 0)
    .map(([sector, data]) => ({
      sector,
      averageTemperature: average(data.ambientTemperatureTotal, data.validEnvironmentReadings),
    }))
    .sort((first, second) => second.averageTemperature - first.averageTemperature)[0]

  if (hottestSector) {
    insights.push({
      id: 'setor-exposto',
      title: `Maior temperatura ambiente média: ${hottestSector.sector}`,
      description: `O setor registrou média de ${round(hottestSector.averageTemperature)} °C. Use este dado no planejamento de pausas e rodízios.`,
      tone: 'attention',
    })
  }

  const longestExposure = [...collaborators].sort(
    (first, second) => second.estimatedAlertMinutes - first.estimatedAlertMinutes,
  )[0]

  if (longestExposure?.estimatedAlertMinutes > 0) {
    insights.push({
      id: 'maior-exposicao',
      title: `Maior tempo estimado em alerta: ${longestExposure.name}`,
      description: `Foram estimados ${longestExposure.estimatedAlertMinutes} minutos em condição de atenção ou crítica no período.`,
      tone: longestExposure.criticalReadings > 0 ? 'critical' : 'attention',
    })
  }

  return insights.slice(0, 3)
}
