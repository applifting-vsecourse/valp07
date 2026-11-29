import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { likeQuack } from "@/features/quack/api/likeQuack"
import { quackKeys } from "@/features/quack/api/quackKeys"
import type { Quack } from "@/features/quack/api/quackSchemas"
import { unlikeQuack } from "@/features/quack/api/unlikeQuack"

function updateQuackLike(quack: Quack, quackId: string, isNowLiked: boolean): Quack {
  if (quack.id !== quackId) return quack
  const currentCount = quack.likeCount ?? 0
  const nextCount = isNowLiked ? currentCount + 1 : Math.max(0, currentCount - 1)
  return {
    ...quack,
    likedByMe: isNowLiked,
    likeCount: nextCount,
  }
}

export function useToggleLike() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ quackId, isLiked }: { quackId: string; isLiked: boolean }) =>
      isLiked ? unlikeQuack(quackId) : likeQuack(quackId),
    onMutate: async ({ quackId, isLiked }) => {
      await queryClient.cancelQueries({ queryKey: quackKeys.all() })
      const previousQueries = queryClient.getQueriesData<Quack | Quack[]>({
        queryKey: quackKeys.all(),
      })

      const isNowLiked = !isLiked
      queryClient.setQueriesData<Quack | Quack[]>({ queryKey: quackKeys.all() }, (old) => {
        if (!old) return old
        if (Array.isArray(old)) {
          return old.map((quack) => updateQuackLike(quack, quackId, isNowLiked))
        }
        if (typeof old === "object" && "id" in old) {
          return updateQuackLike(old, quackId, isNowLiked)
        }
        return old
      })

      return { previousQueries }
    },
    onError: (_err, _vars, context) => {
      if (context?.previousQueries) {
        for (const [key, data] of context.previousQueries) {
          queryClient.setQueryData(key, data)
        }
      }
      toast.error("Unable to update like. Please try again.")
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: quackKeys.all() })
    },
  })
}
