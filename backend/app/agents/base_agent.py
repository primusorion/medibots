"""
Base AI Agent with tool-calling capabilities for Healthcare RCM.
"""
import logging
import asyncio
from typing import Any, Dict, List, Optional, Callable
from datetime import datetime
from abc import ABC, abstractmethod

logger = logging.getLogger(__name__)


class AgentTool:
    def __init__(self, name: str, description: str, func: Callable):
        self.name = name
        self.description = description
        self.func = func

    async def run(self, **kwargs) -> Any:
        if asyncio.iscoroutinefunction(self.func):
            return await self.func(**kwargs)
        return self.func(**kwargs)


class AgentMemory:
    """Short-term agent memory for multi-step reasoning."""

    def __init__(self, max_steps: int = 10):
        self.steps: List[Dict] = []
        self.max_steps = max_steps
        self.context: Dict[str, Any] = {}

    def add_observation(self, thought: str, action: str, result: Any):
        self.steps.append({
            "thought": thought,
            "action": action,
            "result": result,
            "timestamp": datetime.utcnow().isoformat(),
        })
        if len(self.steps) > self.max_steps:
            self.steps.pop(0)

    def get_summary(self) -> str:
        return "\n".join([
            f"Step {i+1}: {s['action']} → {s['result']}"
            for i, s in enumerate(self.steps)
        ])


class BaseRCMAgent(ABC):
    """Abstract base class for all RCM AI Agents."""

    def __init__(self, name: str, description: str, db=None):
        self.name = name
        self.description = description
        self.db = db
        self.tools: Dict[str, AgentTool] = {}
        self.memory = AgentMemory()
        self.logger = logging.getLogger(f"agent.{name}")

    def register_tool(self, tool: AgentTool):
        self.tools[tool.name] = tool

    @abstractmethod
    async def run(self, input_data: Dict[str, Any]) -> Dict[str, Any]:
        pass

    async def use_tool(self, tool_name: str, **kwargs) -> Any:
        if tool_name not in self.tools:
            raise ValueError(f"Tool '{tool_name}' not registered in agent '{self.name}'")
        self.logger.info(f"Using tool: {tool_name} with args: {kwargs}")
        result = await self.tools[tool_name].run(**kwargs)
        return result

    async def think_and_act(self, thought: str, tool_name: str, **kwargs) -> Any:
        """ReAct pattern: Reason then Act."""
        self.logger.info(f"[{self.name}] Thought: {thought}")
        result = await self.use_tool(tool_name, **kwargs)
        self.memory.add_observation(thought, tool_name, str(result)[:200])
        return result

    def _build_response(self, success: bool, data: Any, 
                        insights: List[str] = None, 
                        confidence: float = 1.0) -> Dict[str, Any]:
        return {
            "agent": self.name,
            "success": success,
            "data": data,
            "insights": insights or [],
            "confidence": confidence,
            "reasoning_steps": self.memory.steps,
            "completed_at": datetime.utcnow().isoformat(),
        }
