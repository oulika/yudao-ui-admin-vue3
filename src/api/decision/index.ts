import request from '@/config/axios'

export interface DecisionHealth {
  status: string
}

export const DecisionApi = {
  getHealth: async (): Promise<DecisionHealth> => {
    return await request.get({ url: '/decision/health' })
  }
}
