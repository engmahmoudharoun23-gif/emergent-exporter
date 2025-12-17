import React, { useState, useEffect } from 'react';
import axios from 'axios';
import Layout from '../components/Layout';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

function SupportMessages({ user, onLogout }) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    fetchMessages();
  }, [filter]);

  const fetchMessages = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const url = filter ? `${API}/support/messages?status=${filter}` : `${API}/support/messages`;
      const response = await axios.get(url, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setMessages(response.data);
    } catch (error) {
      console.error('Error fetching messages:', error);
    } finally {
      setLoading(false);
    }
  };

  const updateStatus = async (messageId, newStatus) => {
    try {
      const token = localStorage.getItem('token');
      await axios.patch(
        `${API}/support/messages/${messageId}/status?status=${encodeURIComponent(newStatus)}`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      fetchMessages(); // تحديث القائمة
    } catch (error) {
      alert('حدث خطأ في تحديث الحالة');
    }
  };

  const deleteMessage = async (messageId) => {
    if (!window.confirm('هل أنت متأكد من حذف هذه الرسالة؟')) return;
    
    try {
      const token = localStorage.getItem('token');
      await axios.delete(`${API}/support/messages/${messageId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchMessages(); // تحديث القائمة
    } catch (error) {
      alert('حدث خطأ في حذف الرسالة');
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'جديدة': return 'bg-red-100 text-red-800';
      case 'قيد المعالجة': return 'bg-yellow-100 text-yellow-800';
      case 'تم الحل': return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <Layout user={user} onLogout={onLogout}>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <h2 className="text-3xl font-bold text-gray-900">رسائل الدعم</h2>
        </div>

        {/* فلتر الحالة */}
        <div className="bg-white rounded-lg shadow p-4">
          <label className="block text-sm font-medium text-gray-700 mb-2">تصفية حسب الحالة:</label>
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">جميع الرسائل</option>
            <option value="جديدة">جديدة</option>
            <option value="قيد المعالجة">قيد المعالجة</option>
            <option value="تم الحل">تم الحل</option>
          </select>
        </div>

        {/* قائمة الرسائل */}
        {loading ? (
          <div className="text-center py-8">جارِ التحميل...</div>
        ) : messages.length === 0 ? (
          <div className="bg-white rounded-lg shadow p-8 text-center text-gray-500">
            لا توجد رسائل
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((msg) => (
              <div key={msg.id} className="bg-white rounded-lg shadow p-6">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="text-xl font-bold text-gray-900">{msg.name}</h3>
                    <p className="text-sm text-gray-500">{msg.email}</p>
                    {msg.username && (
                      <p className="text-sm text-blue-600 font-medium">المستخدم: {msg.username}</p>
                    )}
                  </div>
                  <span className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(msg.status)}`}>
                    {msg.status}
                  </span>
                </div>

                <div className="bg-gray-50 rounded-lg p-4 mb-4">
                  <p className="text-gray-700 whitespace-pre-wrap">{msg.message}</p>
                </div>

                <div className="flex justify-between items-center text-sm text-gray-500">
                  <span>{new Date(msg.created_at).toLocaleString('ar-EG')}</span>
                  {msg.resolved_by && (
                    <span className="text-green-600">تم الحل بواسطة: {msg.resolved_by}</span>
                  )}
                </div>

                {/* أزرار تحديث الحالة والحذف */}
                <div className="mt-4 flex gap-2 flex-wrap">
                  {msg.status === 'جديدة' && (
                    <button
                      onClick={() => updateStatus(msg.id, 'قيد المعالجة')}
                      className="px-4 py-2 bg-yellow-500 text-white rounded-lg hover:bg-yellow-600 transition"
                    >
                      بدء المعالجة
                    </button>
                  )}
                  {msg.status !== 'تم الحل' && (
                    <button
                      onClick={() => updateStatus(msg.id, 'تم الحل')}
                      className="px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition"
                    >
                      تم الحل
                    </button>
                  )}
                  {/* زر الحذف - يظهر دائماً */}
                  <button
                    onClick={() => deleteMessage(msg.id)}
                    className="px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition flex items-center gap-1"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                    حذف
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}

export default SupportMessages;
