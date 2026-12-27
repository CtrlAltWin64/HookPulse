import asyncio
import json
import time
from typing import Any, AsyncIterator

from aiokafka import AIOKafkaConsumer, AIOKafkaProducer

from app.config import settings


class EventBus:
    """Priority-aware event streaming bus (Kafka/Redpanda in prod, asyncio.PriorityQueue in local dev)."""

    def __init__(self) -> None:
        self._producer: AIOKafkaProducer | None = None
        self._local_queue: asyncio.PriorityQueue[tuple[int, float, dict[str, Any]]] = asyncio.PriorityQueue()

    async def start_producer(self) -> None:
        if not settings.USE_IN_MEMORY_INFRA:
            self._producer = AIOKafkaProducer(
                bootstrap_servers=settings.KAFKA_BOOTSTRAP_SERVERS,
                value_serializer=lambda v: json.dumps(v).encode("utf-8"),
            )
            await self._producer.start()

    async def stop_producer(self) -> None:
        if self._producer is not None:
            await self._producer.stop()

    async def publish(self, event_id: str, priority: str = "normal", delay_sec: float = 0.0) -> None:
        message = {"event_id": event_id, "priority": priority, "deliver_after": time.time() + delay_sec}
        if self._producer is not None:
            topic = settings.KAFKA_TOPIC_HIGH if priority == "high" else settings.KAFKA_TOPIC_NORMAL
            await self._producer.send_and_wait(topic, message)
            return

        rank = 0 if priority == "high" else 1
        await self._local_queue.put((rank, message["deliver_after"], message))

    async def consume(self) -> AsyncIterator[dict[str, Any]]:
        if not settings.USE_IN_MEMORY_INFRA:
            consumer = AIOKafkaConsumer(
                settings.KAFKA_TOPIC_HIGH,
                settings.KAFKA_TOPIC_NORMAL,
                bootstrap_servers=settings.KAFKA_BOOTSTRAP_SERVERS,
                group_id="hookpulse-workers",
                value_deserializer=lambda m: json.loads(m.decode("utf-8")),
                auto_offset_reset="earliest",
            )
            await consumer.start()
            try:
                async for record in consumer:
                    yield record.value
            finally:
                await consumer.stop()
            return

        while True:
            rank, deliver_after, msg = await self._local_queue.get()
            now = time.time()
            if deliver_after > now:
                await asyncio.sleep(min(deliver_after - now, 1.0))
                if deliver_after > time.time():
                    await self._local_queue.put((rank, deliver_after, msg))
                    continue
            yield msg


event_bus = EventBus()
