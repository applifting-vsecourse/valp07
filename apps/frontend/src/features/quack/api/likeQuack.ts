import { api } from "@/lib/api-client"

export const likeQuack = async (quackId: string): Promise<void> => {
  await api.post(`quacks/${quackId}/like`)
}
