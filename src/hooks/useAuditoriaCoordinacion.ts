import { useCallback } from 'react'
import { useCollection } from './useCollection'
import { dataService } from '../services/dataService'
import type {
  AcuerdoPedagogico,
  AcompanamientoProgramado,
  AuditoriaCoordinacionConfig,
  EvidenciaPedagogica,
  FichaObservacion,
  PlanAcompanamiento,
  PlanMejoraPedagogica,
  RegistroRetroalimentacion,
  RegistroTransversal,
} from '../types/auditoriaCoordinacion'

export function useAuditoriaCoordinacion() {
  const configs = useCollection<AuditoriaCoordinacionConfig>(dataService.getAudCoordConfigs, dataService.saveAudCoordConfig, dataService.deleteAudCoordConfig)
  const evidencias = useCollection<EvidenciaPedagogica>(dataService.getAudCoordEvidencias, dataService.saveAudCoordEvidencia, dataService.deleteAudCoordEvidencia)
  const planes = useCollection<PlanAcompanamiento>(dataService.getAudCoordPlanes, dataService.saveAudCoordPlan, dataService.deleteAudCoordPlan)
  const observaciones = useCollection<FichaObservacion>(dataService.getAudCoordObservaciones, dataService.saveAudCoordObservacion, dataService.deleteAudCoordObservacion)
  const retroalimentaciones = useCollection<RegistroRetroalimentacion>(dataService.getAudCoordRetroalimentaciones, dataService.saveAudCoordRetroalimentacion, dataService.deleteAudCoordRetroalimentacion)
  const acuerdos = useCollection<AcuerdoPedagogico>(dataService.getAudCoordAcuerdos, dataService.saveAudCoordAcuerdo, dataService.deleteAudCoordAcuerdo)
  const planesMejora = useCollection<PlanMejoraPedagogica>(dataService.getAudCoordPlanesMejora, dataService.saveAudCoordPlanMejora, dataService.deleteAudCoordPlanMejora)
  const calendario = useCollection<AcompanamientoProgramado>(dataService.getAudCoordCalendario, dataService.saveAudCoordCalendario, dataService.deleteAudCoordCalendario)
  const transversales = useCollection<RegistroTransversal>(dataService.getAudCoordTransversales, dataService.saveAudCoordTransversal, dataService.deleteAudCoordTransversal)

  const loading = configs.loading || evidencias.loading || planes.loading || observaciones.loading || retroalimentaciones.loading || acuerdos.loading || planesMejora.loading || calendario.loading || transversales.loading
  const error = configs.error || evidencias.error || planes.error || observaciones.error || retroalimentaciones.error || acuerdos.error || planesMejora.error || calendario.error || transversales.error
  const refresh = useCallback(async () => {
    await Promise.all([
      configs.refresh(), evidencias.refresh(), planes.refresh(), observaciones.refresh(),
      retroalimentaciones.refresh(), acuerdos.refresh(), planesMejora.refresh(), calendario.refresh(), transversales.refresh(),
    ])
  }, [configs, evidencias, planes, observaciones, retroalimentaciones, acuerdos, planesMejora, calendario, transversales])

  return {
    configs, evidencias, planes, observaciones, retroalimentaciones, acuerdos, planesMejora, calendario, transversales,
    loading, error, refresh,
  }
}
