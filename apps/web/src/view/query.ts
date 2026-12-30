import { QueryClient } from '@tanstack/react-query'

export const queryClient = new QueryClient()

export const invalidateQuery = (key: QUERY_KEY[keyof QUERY_KEY][]) => {
  queryClient.invalidateQueries({ queryKey: key })
}

export enum QUERY_KEY {
  getUser = 'getUser',

  listFiles = 'listFiles',
}
