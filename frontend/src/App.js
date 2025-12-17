import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import axios from 'axios';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import Login from './pages/Login';
import Dashboard from './pages/NewDashboard';
import Reports from './pages/Reports';
import ReportForm from './pages/ReportForm';
import Trash from './pages/Trash';
import Users from './pages/Users';
import Settings from './pages/Settings';
import TeamManagement from './pages/TeamManagement';
import SupportMessages from './pages/SupportMessages';
import Contractors from './pages/Contractors';
import Extracts from './pages/Extracts';
import ExtractForm from './pages/ExtractForm';
// import Chat from './pages/Chat'; // تم تعطيل نظام الدردشة
import './App.css';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      fetchUser();
    } else {
      setLoading(false);
    }
  }, []);

  const fetchUser = async () => {
    try {
      const response = await axios.get(`${API}/auth/me`);
      setUser(response.data);
    } catch (error) {
      console.error('Failed to fetch user:', error);
      localStorage.removeItem('token');
      delete axios.defaults.headers.common['Authorization'];
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = (token, userData) => {
    localStorage.setItem('token', token);
    axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    setUser(userData);
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    delete axios.defaults.headers.common['Authorization'];
    setUser(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-xl text-gray-600">جاري التحميل...</div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={user ? <Navigate to="/" /> : <Login onLogin={handleLogin} />}
        />
        <Route
          path="/"
          element={user ? <Dashboard user={user} onLogout={handleLogout} /> : <Navigate to="/login" />}
        />
        <Route
          path="/reports"
          element={user ? <Reports user={user} onLogout={handleLogout} /> : <Navigate to="/login" />}
        />
        <Route
          path="/reports/new"
          element={user ? <ReportForm user={user} onLogout={handleLogout} /> : <Navigate to="/login" />}
        />
        <Route
          path="/reports/edit/:id"
          element={user ? <ReportForm user={user} onLogout={handleLogout} /> : <Navigate to="/login" />}
        />
        <Route
          path="/trash"
          element={user ? <Trash user={user} onLogout={handleLogout} /> : <Navigate to="/login" />}
        />
        <Route
          path="/users"
          element={user ? <Users user={user} onLogout={handleLogout} /> : <Navigate to="/login" />}
        />
        <Route
          path="/settings"
          element={user ? <Settings user={user} onLogout={handleLogout} /> : <Navigate to="/login" />}
        />
        <Route
          path="/team"
          element={user ? <TeamManagement user={user} onLogout={handleLogout} /> : <Navigate to="/login" />}
        />
        <Route
          path="/support-messages"
          element={user && (user.role === 'admin' || user.username === 'Eng Mahmoud Haroun' || user.username === 'mahmoud_haroun') ? <SupportMessages user={user} onLogout={handleLogout} /> : <Navigate to={user ? "/" : "/login"} />}
        />
        <Route
          path="/contractors"
          element={user ? <Contractors user={user} onLogout={handleLogout} /> : <Navigate to="/login" />}
        />
        <Route
          path="/extracts"
          element={user ? <Extracts user={user} onLogout={handleLogout} /> : <Navigate to="/login" />}
        />
        <Route
          path="/extracts/new"
          element={user ? <ExtractForm user={user} onLogout={handleLogout} /> : <Navigate to="/login" />}
        />
        <Route
          path="/extracts/edit/:id"
          element={user ? <ExtractForm user={user} onLogout={handleLogout} /> : <Navigate to="/login" />}
        />
        {/* تم تعطيل نظام الدردشة */}
        {/* <Route
          path="/chat"
          element={user ? <Chat user={user} onLogout={handleLogout} /> : <Navigate to="/login" />}
        /> */}

      </Routes>
      <ToastContainer
        position="top-center"
        autoClose={3000}
        hideProgressBar={false}
        newestOnTop={true}
        closeOnClick
        rtl={true}
        pauseOnFocusLoss
        draggable
        pauseOnHover
        theme="light"
        style={{ fontSize: '16px', fontFamily: 'Cairo, sans-serif' }}
      />
    </BrowserRouter>
  );
}

export default App;
