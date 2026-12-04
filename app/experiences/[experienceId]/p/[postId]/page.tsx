import { redirect } from "next/navigation";

// Shared post links (…/app/p/<postId>/) land here. The feed opens the post itself via ?post=<id>.
export default async function PostPage({
	params,
}: {
	params: Promise<{ experienceId: string; postId: string }>;
}) {
	const { experienceId, postId } = await params;
	redirect(`/experiences/${encodeURIComponent(experienceId)}?post=${encodeURIComponent(postId)}`);
}
