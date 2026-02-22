import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Layout from "@/components/Layout";
import Dashboard from "@/pages/Dashboard";
import Claims from "@/pages/Claims";
import Patients from "@/pages/Patients";
import RPAMonitor from "@/pages/RPAMonitor";
import AIAgents from "@/pages/AIAgents";
import Analytics from "@/pages/Analytics";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="claims" element={<Claims />} />
          <Route path="patients" element={<Patients />} />
          <Route path="rpa" element={<RPAMonitor />} />
          <Route path="agents" element={<AIAgents />} />
          <Route path="analytics" element={<Analytics />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
