// the parts of Yuka (MIT, https://mugen87.github.io/yuka/) this project uses
declare module 'yuka' {
  export class Vector3 {
    x: number
    y: number
    z: number
    constructor(x?: number, y?: number, z?: number)
    set(x: number, y: number, z: number): this
    copy(v: Vector3): this
    length(): number
  }
  export class SteeringBehavior {
    active: boolean
    weight: number
  }
  export class ArriveBehavior extends SteeringBehavior {
    constructor(target?: Vector3, deceleration?: number, tolerance?: number)
    target: Vector3
    deceleration: number
    tolerance: number
  }
  export class SeekBehavior extends SteeringBehavior {
    constructor(target?: Vector3)
    target: Vector3
  }
  export class Vehicle {
    position: Vector3
    velocity: Vector3
    mass: number
    maxSpeed: number
    maxForce: number
    updateOrientation: boolean
    steering: { add(b: SteeringBehavior): void; clear(): void }
    update(dt: number): this
  }
  export class State<T> {
    enter(owner: T): void
    execute(owner: T): void
    exit(owner: T): void
  }
  export class StateMachine<T> {
    constructor(owner: T)
    currentState: State<T> | null
    add(id: string, state: State<T>): this
    changeTo(id: string): this
    in(id: string): boolean
    update(): this
  }
}
