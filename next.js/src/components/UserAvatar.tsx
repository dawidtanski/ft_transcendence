import Image from "next/image";

type UserAvatarProps = {
  user: {
    id: number;
    avatarURL: string;
  };
  size?: number;
};

export default function UserAvatar({ user, size = 40 }: UserAvatarProps) {
  const defaultAvatar = "https://api.dicebear.com/10.x/lorelei/svg?seed=default";
  const avatarURL = !user.avatarURL || user.avatarURL === defaultAvatar
    ? `https://api.dicebear.com/10.x/lorelei/svg?seed=user-${user.id}`
    : user.avatarURL;

  return (
    <Image
      src={avatarURL}
      alt=""
      width={size}
      height={size}
      unoptimized
      className="shrink-0 rounded-full border border-purple-300/20 bg-purple-50"
    />
  );
}
