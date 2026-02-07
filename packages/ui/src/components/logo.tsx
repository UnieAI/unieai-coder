import { ComponentProps } from "solid-js"
import logo from "../assets/logo.png"

export const Mark = (props: { class?: string }) => {
  return (
    <img
      data-component="logo-mark"
      src={logo}
      alt="UnieAI Agent"
      classList={{ [props.class ?? ""]: !!props.class }}
    />
  )
}

export const Splash = (props: Pick<ComponentProps<"img">, "ref" | "class">) => {
  return (
    <img
      ref={props.ref}
      data-component="logo-splash"
      src={logo}
      alt="UnieAI Agent"
      classList={{ [props.class ?? ""]: !!props.class }}
    />
  )
}

export const Logo = (props: { class?: string }) => {
  return (
    <img
      data-component="logo"
      src={logo}
      alt="UnieAI Agent"
      classList={{ [props.class ?? ""]: !!props.class }}
    />
  )
}
