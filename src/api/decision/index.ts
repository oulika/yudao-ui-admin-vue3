import request from '@/config/axios'

export interface DecisionHealth {
  status: string
}

export const DecisionApi = {
  getHealth: async (): Promise<DecisionHealth> => {
    return await request.get({ url: '/decision/health' })
  }
}

export interface DecisionDataSource {
  id?: number
  sourceCode: string
  sourceName: string
  sourceType: string
  jdbcUrl: string
  username?: string
  passwordConfigKey: string
  status?: number
  remark?: string
}

export const DecisionDataSourceApi = {
  getList: async (sourceType?: string): Promise<DecisionDataSource[]> => {
    return await request.get({ url: '/decision/data-source/list', params: { sourceType } })
  },
  create: async (data: DecisionDataSource): Promise<number> => {
    return await request.post({ url: '/decision/data-source/create', data })
  },
  update: async (data: DecisionDataSource): Promise<void> => {
    await request.put({ url: '/decision/data-source/update', data })
  }
}