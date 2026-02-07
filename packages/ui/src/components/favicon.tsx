import { Link, Meta } from "@solidjs/meta"

export const Favicon = () => {
  return (
    <>
      <Link rel="icon" type="image/png" href="/app-icon.png" />
      <Link rel="apple-touch-icon" href="/app-icon.png" />
      <Link rel="manifest" href="/site.webmanifest" />
      <Meta name="apple-mobile-web-app-title" content="UnieAI Agent" />
    </>
  )
}
