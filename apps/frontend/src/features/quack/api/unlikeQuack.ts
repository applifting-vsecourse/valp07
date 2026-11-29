import { api } from "@/lib/api-client"

export const unlikeQuack = async (quackId: string): Promise<void> => {
  await api.delete(`quacks/${quackId}/like`)
}
