import asyncio

from app.database import init_db
from app.infra.event_bus import event_bus
from app.infra.state_store import state_store
from app.services.worker import run_worker_loop


async def main() -> None:
    await init_db()
    await state_store.connect()
    await event_bus.start_producer()
    try:
        await run_worker_loop()
    finally:
        await event_bus.stop_producer()
        await state_store.close()


if __name__ == "__main__":
    asyncio.run(main())
