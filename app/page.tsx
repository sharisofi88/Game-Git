"use client"

import { useEffect, useRef, useState, useCallback } from "react"
import { Button } from "@/components/ui/button"

const WORLD_WIDTH = 1600
const WORLD_HEIGHT = 480

const GRAVITY = 0.6
const JUMP_FORCE = -14
const MOVE_SPEED = 2.5
const PLAYER_SIZE = 32
const TILE_SIZE = 16
const TOTAL_CHERRIES = 5
const GAME_TIME = 30

type GameState = "menu" | "levels" | "playing" | "win" | "lose_time" | "lose_fall"

interface Platform {
  x: number
  y: number
  width: number
  height: number
}

interface Cherry {
  x: number
  y: number
  collected: boolean
  frame: number
}

interface Player {
  x: number
  y: number
  vx: number
  vy: number
  onGround: boolean
  frame: number
  facingRight: boolean
}

interface LevelConfig {
  platforms: Platform[]
  cherries: { x: number; y: number }[]
  playerStart: { x: number; y: number }
}

const LEVELS: LevelConfig[] = [
  // Level 1 - Original
  {
    platforms: [
      { x: 0, y: 380, width: 200, height: 100 },
      { x: 280, y: 380, width: 180, height: 100 },
      { x: 540, y: 380, width: 200, height: 100 },
      { x: 820, y: 380, width: 160, height: 100 },
      { x: 1060, y: 380, width: 200, height: 100 },
      { x: 1340, y: 380, width: 260, height: 100 },
      { x: 120, y: 300, width: 80, height: 16 },
      { x: 300, y: 260, width: 96, height: 16 },
      { x: 480, y: 220, width: 80, height: 16 },
      { x: 700, y: 280, width: 96, height: 16 },
      { x: 900, y: 240, width: 80, height: 16 },
      { x: 1100, y: 200, width: 96, height: 16 },
      { x: 1300, y: 260, width: 80, height: 16 },
    ],
    cherries: [
      { x: 140, y: 260 },
      { x: 500, y: 180 },
      { x: 720, y: 240 },
      { x: 1120, y: 160 },
      { x: 1320, y: 220 },
    ],
    playerStart: { x: 50, y: 300 },
  },
  // Level 2 - Harder with more gaps and smaller platforms
  {
    platforms: [
      { x: 0, y: 380, width: 120, height: 100 },
      { x: 200, y: 380, width: 100, height: 100 },
      { x: 400, y: 380, width: 80, height: 100 },
      { x: 580, y: 380, width: 100, height: 100 },
      { x: 780, y: 380, width: 80, height: 100 },
      { x: 960, y: 380, width: 120, height: 100 },
      { x: 1180, y: 380, width: 80, height: 100 },
      { x: 1360, y: 380, width: 240, height: 100 },
      { x: 80, y: 300, width: 64, height: 16 },
      { x: 220, y: 250, width: 64, height: 16 },
      { x: 380, y: 200, width: 64, height: 16 },
      { x: 520, y: 280, width: 64, height: 16 },
      { x: 680, y: 220, width: 64, height: 16 },
      { x: 850, y: 180, width: 64, height: 16 },
      { x: 1000, y: 240, width: 64, height: 16 },
      { x: 1150, y: 300, width: 64, height: 16 },
      { x: 1300, y: 200, width: 80, height: 16 },
    ],
    cherries: [
      { x: 240, y: 210 },
      { x: 400, y: 160 },
      { x: 700, y: 180 },
      { x: 870, y: 140 },
      { x: 1320, y: 160 },
    ],
    playerStart: { x: 30, y: 300 },
  },
]

export default function Game() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [gameState, setGameState] = useState<GameState>("menu")
  const [currentLevel, setCurrentLevel] = useState(0)

  const timeLeftRef = useRef(GAME_TIME)
  const cherriesCollectedRef = useRef(0)
  const [displayTime, setDisplayTime] = useState(GAME_TIME)
  const [displayCherries, setDisplayCherries] = useState(0)

  const cameraRef = useRef({ x: 0, y: 0 })

  const playerRef = useRef<Player>({
    x: 50,
    y: 300,
    vx: 0,
    vy: 0,
    onGround: false,
    frame: 0,
    facingRight: true,
  })

  const keysRef = useRef<{ [key: string]: boolean }>({})
  const cherriesRef = useRef<Cherry[]>([])
  const platformsRef = useRef<Platform[]>(LEVELS[0].platforms)
  const animationFrameRef = useRef<number>(0)
  const lastTimeRef = useRef<number>(0)
  const frameCountRef = useRef<number>(0)
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const gameStateRef = useRef<GameState>("menu")

  const imagesRef = useRef<{
    player: HTMLImageElement | null
    background: HTMLImageElement | null
    cherries: HTMLImageElement | null
    terrain: HTMLImageElement | null
  }>({
    player: null,
    background: null,
    cherries: null,
    terrain: null,
  })

  const initCherries = useCallback((levelIndex: number) => {
    cherriesRef.current = LEVELS[levelIndex].cherries.map((c) => ({
      ...c,
      collected: false,
      frame: 0,
    }))
  }, [])

  const resetGame = useCallback(
    (levelIndex: number) => {
      const level = LEVELS[levelIndex]
      playerRef.current = {
        x: level.playerStart.x,
        y: level.playerStart.y,
        vx: 0,
        vy: 0,
        onGround: false,
        frame: 0,
        facingRight: true,
      }
      platformsRef.current = level.platforms
      initCherries(levelIndex)
      timeLeftRef.current = GAME_TIME
      cherriesCollectedRef.current = 0
      cameraRef.current = { x: 0, y: 0 }
      setDisplayTime(GAME_TIME)
      setDisplayCherries(0)
    },
    [initCherries],
  )

  const [viewport, setViewport] = useState({ width: 800, height: 600 })

  useEffect(() => {
    const updateSize = () => {
      setViewport({
        width: window.innerWidth,
        height: window.innerHeight,
      })
    }

    updateSize()
    window.addEventListener("resize", updateSize)
    return () => window.removeEventListener("resize", updateSize)
  }, [])

  useEffect(() => {
    const loadImage = (src: string): Promise<HTMLImageElement> => {
      return new Promise((resolve) => {
        const img = new Image()
        img.crossOrigin = "anonymous"
        img.onload = () => resolve(img)
        img.src = src
      })
    }

    Promise.all([
      loadImage("/sprites/run.png"),
      loadImage("/sprites/background.png"),
      loadImage("/sprites/cherries.png"),
      loadImage("/sprites/terrain.png"),
    ]).then(([player, background, cherries, terrain]) => {
      imagesRef.current = { player, background, cherries, terrain }
    })

    initCherries(0)
  }, [initCherries])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase()
      keysRef.current[key] = true
      if (e.key === "ArrowLeft") keysRef.current["arrowleft"] = true
      if (e.key === "ArrowRight") keysRef.current["arrowright"] = true
      if (e.key === "ArrowUp") keysRef.current["arrowup"] = true
      if (e.key === " " || key === "w" || e.key === "ArrowUp") {
        e.preventDefault()
      }
    }

    const handleKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase()
      keysRef.current[key] = false
      if (e.key === "ArrowLeft") keysRef.current["arrowleft"] = false
      if (e.key === "ArrowRight") keysRef.current["arrowright"] = false
      if (e.key === "ArrowUp") keysRef.current["arrowup"] = false
    }

    window.addEventListener("keydown", handleKeyDown)
    window.addEventListener("keyup", handleKeyUp)

    return () => {
      window.removeEventListener("keydown", handleKeyDown)
      window.removeEventListener("keyup", handleKeyUp)
    }
  }, [])

  useEffect(() => {
    if (gameState === "playing") {
      gameStateRef.current = "playing"
      timerIntervalRef.current = setInterval(() => {
        if (gameStateRef.current !== "playing") return

        timeLeftRef.current -= 1
        setDisplayTime(timeLeftRef.current)

        if (timeLeftRef.current <= 0) {
          gameStateRef.current = "lose_time"
          setGameState("lose_time")
        }
      }, 1000)
    } else {
      gameStateRef.current = gameState
    }

    return () => {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current)
        timerIntervalRef.current = null
      }
    }
  }, [gameState])

  const checkCollision = (rect1: { x: number; y: number; width: number; height: number }, rect2: Platform) => {
    return (
      rect1.x < rect2.x + rect2.width &&
      rect1.x + rect1.width > rect2.x &&
      rect1.y < rect2.y + rect2.height &&
      rect1.y + rect1.height > rect2.y
    )
  }

  useEffect(() => {
    if (gameState !== "playing") return

    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const VIEWPORT_WIDTH = viewport.width
    const VIEWPORT_HEIGHT = viewport.height

    const scale = Math.min(VIEWPORT_WIDTH / 600, VIEWPORT_HEIGHT / 400, 2.5)
    const virtualWidth = VIEWPORT_WIDTH / scale
    const virtualHeight = VIEWPORT_HEIGHT / scale

    const gameLoop = (timestamp: number) => {
      if (gameStateRef.current !== "playing") return

      lastTimeRef.current = timestamp
      frameCountRef.current++

      const player = playerRef.current
      const keys = keysRef.current
      const platforms = platformsRef.current

      player.vx = 0
      if (keys["a"] || keys["arrowleft"]) {
        player.vx = -MOVE_SPEED
        player.facingRight = false
      }
      if (keys["d"] || keys["arrowright"]) {
        player.vx = MOVE_SPEED
        player.facingRight = true
      }
      if ((keys[" "] || keys["w"] || keys["arrowup"]) && player.onGround) {
        player.vy = JUMP_FORCE
        player.onGround = false
      }

      player.vy += GRAVITY
      player.x += player.vx
      player.y += player.vy

      player.onGround = false
      for (const platform of platforms) {
        const playerRect = { x: player.x + 8, y: player.y, width: PLAYER_SIZE - 16, height: PLAYER_SIZE }

        if (checkCollision(playerRect, platform)) {
          if (player.vy > 0 && player.y + PLAYER_SIZE - player.vy <= platform.y + 5) {
            player.y = platform.y - PLAYER_SIZE
            player.vy = 0
            player.onGround = true
          } else if (player.vy < 0 && player.y - player.vy >= platform.y + platform.height - 5) {
            player.y = platform.y + platform.height
            player.vy = 0
          } else if (player.vx !== 0) {
            if (player.vx > 0) {
              player.x = platform.x - PLAYER_SIZE + 8
            } else {
              player.x = platform.x + platform.width - 8
            }
          }
        }
      }

      if (player.y > WORLD_HEIGHT + 50) {
        gameStateRef.current = "lose_fall"
        setGameState("lose_fall")
        return
      }

      if (player.x < 0) player.x = 0
      if (player.x > WORLD_WIDTH - PLAYER_SIZE) player.x = WORLD_WIDTH - PLAYER_SIZE

      const targetCamX = player.x + PLAYER_SIZE / 2 - virtualWidth / 2
      const targetCamY = player.y + PLAYER_SIZE / 2 - virtualHeight / 2
      cameraRef.current.x = Math.max(0, Math.min(targetCamX, WORLD_WIDTH - virtualWidth))
      cameraRef.current.y = Math.max(0, Math.min(targetCamY, WORLD_HEIGHT - virtualHeight))

      let collected = 0
      for (const cherry of cherriesRef.current) {
        if (!cherry.collected) {
          const cherryRect = { x: cherry.x, y: cherry.y, width: 32, height: 32 }
          const playerRect = { x: player.x, y: player.y, width: PLAYER_SIZE, height: PLAYER_SIZE }

          if (checkCollision(playerRect, cherryRect)) {
            cherry.collected = true
          }
        }
        if (cherry.collected) collected++

        if (frameCountRef.current % 8 === 0) {
          cherry.frame = (cherry.frame + 1) % 17
        }
      }

      cherriesCollectedRef.current = collected
      setDisplayCherries(collected)

      if (collected >= TOTAL_CHERRIES) {
        gameStateRef.current = "win"
        setGameState("win")
        return
      }

      if (player.vx !== 0 && frameCountRef.current % 4 === 0) {
        player.frame = (player.frame + 1) % 12
      }

      render(ctx, scale, virtualWidth, virtualHeight, platforms)

      animationFrameRef.current = requestAnimationFrame(gameLoop)
    }

    const render = (
      ctx: CanvasRenderingContext2D,
      scale: number,
      virtualWidth: number,
      virtualHeight: number,
      platforms: Platform[],
    ) => {
      const images = imagesRef.current
      const cam = cameraRef.current

      ctx.clearRect(0, 0, VIEWPORT_WIDTH, VIEWPORT_HEIGHT)

      if (images.background) {
        const bgSize = 64
        for (let x = 0; x < VIEWPORT_WIDTH + bgSize; x += bgSize) {
          for (let y = 0; y < VIEWPORT_HEIGHT + bgSize; y += bgSize) {
            ctx.drawImage(images.background, x, y, bgSize, bgSize)
          }
        }
      } else {
        ctx.fillStyle = "#d4a5c9"
        ctx.fillRect(0, 0, VIEWPORT_WIDTH, VIEWPORT_HEIGHT)
      }

      for (const platform of platforms) {
        const screenX = (platform.x - cam.x) * scale
        const screenY = (platform.y - cam.y) * scale

        if (screenX + platform.width * scale < 0 || screenX > VIEWPORT_WIDTH) continue
        if (screenY + platform.height * scale < 0 || screenY > VIEWPORT_HEIGHT) continue

        if (images.terrain) {
          for (let x = 0; x < platform.width; x += TILE_SIZE) {
            for (let y = 0; y < platform.height; y += TILE_SIZE) {
              const isTop = y === 0
              const isLeft = x === 0
              const isRight = x >= platform.width - TILE_SIZE

              let tileX = 16
              let tileY = 0

              if (isTop) {
                if (isLeft) tileX = 0
                else if (isRight) tileX = 32
                else tileX = 16
              } else {
                tileY = 16
                if (isLeft) tileX = 0
                else if (isRight) tileX = 32
                else tileX = 16
              }

              ctx.drawImage(
                images.terrain,
                tileX,
                tileY,
                TILE_SIZE,
                TILE_SIZE,
                screenX + x * scale,
                screenY + y * scale,
                TILE_SIZE * scale,
                TILE_SIZE * scale,
              )
            }
          }
        } else {
          ctx.fillStyle = "#8B6914"
          ctx.fillRect(screenX, screenY, platform.width * scale, platform.height * scale)
          ctx.fillStyle = "#FF69B4"
          ctx.fillRect(screenX, screenY, platform.width * scale, 8 * scale)
        }
      }

      for (const cherry of cherriesRef.current) {
        const screenX = (cherry.x - cam.x) * scale
        const screenY = (cherry.y - cam.y) * scale
        if (screenX + 32 * scale < 0 || screenX > VIEWPORT_WIDTH) continue

        if (!cherry.collected && images.cherries) {
          ctx.drawImage(images.cherries, cherry.frame * 32, 0, 32, 32, screenX, screenY, 32 * scale, 32 * scale)
        } else if (!cherry.collected) {
          ctx.fillStyle = "#e53935"
          ctx.beginPath()
          ctx.arc(screenX + 16 * scale, screenY + 16 * scale, 12 * scale, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      const player = playerRef.current
      const playerScreenX = (player.x - cam.x) * scale
      const playerScreenY = (player.y - cam.y) * scale

      if (images.player) {
        ctx.save()
        if (!player.facingRight) {
          ctx.translate(playerScreenX + PLAYER_SIZE * scale, playerScreenY)
          ctx.scale(-1, 1)
          ctx.drawImage(
            images.player,
            player.frame * PLAYER_SIZE,
            0,
            PLAYER_SIZE,
            PLAYER_SIZE,
            0,
            0,
            PLAYER_SIZE * scale,
            PLAYER_SIZE * scale,
          )
        } else {
          ctx.drawImage(
            images.player,
            player.frame * PLAYER_SIZE,
            0,
            PLAYER_SIZE,
            PLAYER_SIZE,
            playerScreenX,
            playerScreenY,
            PLAYER_SIZE * scale,
            PLAYER_SIZE * scale,
          )
        }
        ctx.restore()
      } else {
        ctx.fillStyle = "#ff69b4"
        ctx.fillRect(playerScreenX, playerScreenY, PLAYER_SIZE * scale, PLAYER_SIZE * scale)
      }

      ctx.fillStyle = "rgba(0, 0, 0, 0.7)"
      ctx.beginPath()
      ctx.roundRect(20, 20, 220, 70, 12)
      ctx.fill()

      ctx.fillStyle = "#ffffff"
      ctx.font = "bold 24px sans-serif"
      ctx.fillText(`Время: ${timeLeftRef.current}с`, 35, 50)
      ctx.fillText(`Вишни: ${cherriesCollectedRef.current}/${TOTAL_CHERRIES}`, 35, 78)
    }

    lastTimeRef.current = performance.now()
    animationFrameRef.current = requestAnimationFrame(gameLoop)

    return () => {
      cancelAnimationFrame(animationFrameRef.current)
    }
  }, [gameState, viewport])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    if (gameState !== "playing") {
      const images = imagesRef.current
      if (images.background) {
        for (let x = 0; x < viewport.width; x += 64) {
          for (let y = 0; y < viewport.height; y += 64) {
            ctx.drawImage(images.background, x, y, 64, 64)
          }
        }
      } else {
        ctx.fillStyle = "#d4a5c9"
        ctx.fillRect(0, 0, viewport.width, viewport.height)
      }
    }
  }, [gameState, viewport])

  const handleStartLevel = (levelIndex: number) => {
    setCurrentLevel(levelIndex)
    resetGame(levelIndex)
    setGameState("playing")
  }

  const handleBackToMenu = () => {
    gameStateRef.current = "menu"
    setGameState("menu")
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current)
      timerIntervalRef.current = null
    }
  }

  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-pink-200 to-pink-400 overflow-hidden">
      <div className="relative w-full h-full">
        <canvas ref={canvasRef} width={viewport.width} height={viewport.height} className="w-full h-full" />

        {gameState === "playing" && (
          <Button
            onClick={handleBackToMenu}
            className="absolute top-4 right-4 bg-pink-600/80 hover:bg-pink-700 text-white px-4 py-2 rounded-lg shadow-lg z-10"
          >
            Меню
          </Button>
        )}

        {gameState === "menu" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50">
            <h1 className="text-5xl font-bold text-white mb-2 drop-shadow-lg text-center px-4">Собери, пока сезон!</h1>
            <p className="text-xl text-pink-200 mb-8">Собери 5 вишенок за 30 секунд!</p>
            <div className="flex flex-col gap-4">
              <Button
                onClick={() => setGameState("levels")}
                className="text-2xl px-10 py-8 bg-pink-500 hover:bg-pink-600 text-white rounded-full shadow-lg"
              >
                Уровни
              </Button>
            </div>
            <div className="mt-8 text-pink-200 text-center text-lg">
              <p className="font-semibold mb-2">Управление:</p>
              <p>A/D или стрелки - движение</p>
              <p>Пробел или W - прыжок</p>
            </div>
          </div>
        )}

        {gameState === "levels" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50">
            <h2 className="text-4xl font-bold text-white mb-8 drop-shadow-lg">Выбери уровень</h2>
            <div className="flex gap-6">
              <Button
                onClick={() => handleStartLevel(0)}
                className="text-xl px-8 py-6 bg-green-500 hover:bg-green-600 text-white rounded-2xl shadow-lg flex flex-col items-center"
              >
                <span className="text-3xl mb-2">1</span>
                <span>Легкий</span>
              </Button>
              <Button
                onClick={() => handleStartLevel(1)}
                className="text-xl px-8 py-6 bg-orange-500 hover:bg-orange-600 text-white rounded-2xl shadow-lg flex flex-col items-center"
              >
                <span className="text-3xl mb-2">2</span>
                <span>Сложный</span>
              </Button>
            </div>
            <Button
              onClick={() => setGameState("menu")}
              className="mt-8 text-lg px-6 py-4 bg-gray-500 hover:bg-gray-600 text-white rounded-full shadow-lg"
            >
              Назад
            </Button>
          </div>
        )}

        {gameState === "win" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50">
            <h2 className="text-4xl font-bold text-green-400 mb-4 drop-shadow-lg text-center px-4">
              Все ягодки собраны в срок!
            </h2>
            <p className="text-xl text-white mb-8">Осталось времени: {displayTime}с</p>
            <div className="flex gap-4">
              <Button
                onClick={() => handleStartLevel(currentLevel)}
                className="text-xl px-8 py-6 bg-green-500 hover:bg-green-600 text-white rounded-full shadow-lg"
              >
                Ещё раз
              </Button>
              <Button
                onClick={handleBackToMenu}
                className="text-xl px-8 py-6 bg-gray-500 hover:bg-gray-600 text-white rounded-full shadow-lg"
              >
                В меню
              </Button>
            </div>
          </div>
        )}

        {gameState === "lose_time" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50">
            <h2 className="text-4xl font-bold text-yellow-400 mb-4 drop-shadow-lg text-center px-4">Сезон прошёл(</h2>
            <p className="text-xl text-white mb-8">
              Собрано: {displayCherries}/{TOTAL_CHERRIES}
            </p>
            <div className="flex gap-4">
              <Button
                onClick={() => handleStartLevel(currentLevel)}
                className="text-xl px-8 py-6 bg-yellow-500 hover:bg-yellow-600 text-white rounded-full shadow-lg"
              >
                Ещё раз
              </Button>
              <Button
                onClick={handleBackToMenu}
                className="text-xl px-8 py-6 bg-gray-500 hover:bg-gray-600 text-white rounded-full shadow-lg"
              >
                В меню
              </Button>
            </div>
          </div>
        )}

        {gameState === "lose_fall" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50">
            <h2 className="text-4xl font-bold text-red-400 mb-4 drop-shadow-lg text-center px-4">
              Кто-то съел забродившей вишни...
            </h2>
            <div className="flex gap-4">
              <Button
                onClick={() => handleStartLevel(currentLevel)}
                className="text-xl px-8 py-6 bg-red-500 hover:bg-red-600 text-white rounded-full shadow-lg"
              >
                Ещё раз
              </Button>
              <Button
                onClick={handleBackToMenu}
                className="text-xl px-8 py-6 bg-gray-500 hover:bg-gray-600 text-white rounded-full shadow-lg"
              >
                В меню
              </Button>
            </div>
          </div>
        )}
      </div>

      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex gap-6 md:hidden">
        <Button
          className="w-16 h-16 text-3xl bg-pink-500/80"
          onTouchStart={() => (keysRef.current["arrowleft"] = true)}
          onTouchEnd={() => (keysRef.current["arrowleft"] = false)}
        >
          ←
        </Button>
        <Button
          className="w-16 h-16 text-3xl bg-pink-500/80"
          onTouchStart={() => (keysRef.current[" "] = true)}
          onTouchEnd={() => (keysRef.current[" "] = false)}
        >
          ↑
        </Button>
        <Button
          className="w-16 h-16 text-3xl bg-pink-500/80"
          onTouchStart={() => (keysRef.current["arrowright"] = true)}
          onTouchEnd={() => (keysRef.current["arrowright"] = false)}
        >
          →
        </Button>
      </div>
    </div>
  )
}
