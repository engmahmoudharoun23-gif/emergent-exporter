import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import Layout from '../components/Layout';
import { useTranslation } from 'react-i18next';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;
// إنشاء WebSocket URL بشكل صحيح
const WS_URL = BACKEND_URL.replace(/^https?:/, (match) => match === 'https:' ? 'wss:' : 'ws:');

function Chat({ user, onLogout }) {
  const { t } = useTranslation();
  const [conversations, setConversations] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [ws, setWs] = useState(null);
  const [allUsers, setAllUsers] = useState([]);
  const [showNewChatModal, setShowNewChatModal] = useState(false);
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [editText, setEditText] = useState('');
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(scrollToBottom, [messages]);

  // WebSocket connection
  useEffect(() => {
    if (!user) return;
    
    const token = localStorage.getItem('token');
    if (!token) {
      console.error('❌ No authentication token found');
      return;
    }
    
    const websocket = new WebSocket(`${WS_URL}/api/ws/chat/${user.id}?token=${token}`);
    
    websocket.onopen = () => {
      console.log('✅ WebSocket connected');
    };
    
    websocket.onmessage = (event) => {
      const data = JSON.parse(event.data);
      
      if (data.type === 'new_message') {
        // رسالة جديدة
        setMessages(prev => [...prev, data.message]);
        
        // تحديث المحادثات
        fetchConversations();
        
        // صوت التنبيه
        const audio = new Audio('/notification.mp3');
        audio.play().catch(() => {});
        
        // إرسال تأكيد التوصيل
        websocket.send(JSON.stringify({
          type: 'delivered',
          message_id: data.message.id,
          sender_id: data.message.sender_id
        }));
      } else if (data.type === 'message_edited') {
        // تحديث رسالة معدلة
        setMessages(prev => prev.map(msg => 
          msg.id === data.message_id 
            ? {...msg, message: data.new_message, is_edited: true} 
            : msg
        ));
      } else if (data.type === 'messages_read') {
        // تحديث حالة القراءة
        setMessages(prev => prev.map(msg => 
          msg.receiver_id === data.reader_id 
            ? {...msg, is_read: true} 
            : msg
        ));
      }
    };
    
    websocket.onerror = (error) => {
      console.error('❌ WebSocket error:', error);
    };
    
    setWs(websocket);
    
    return () => {
      websocket.close();
    };
  }, [user]);

  // جلب المحادثات
  const fetchConversations = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${API}/chat/conversations`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setConversations(response.data);
    } catch (error) {
      console.error('Error fetching conversations:', error);
    }
  };

  useEffect(() => {
    fetchConversations();
  }, []);

  // جلب الرسائل مع مستخدم
  const fetchMessages = async (userId) => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${API}/chat/messages/${userId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setMessages(response.data);
    } catch (error) {
      console.error('Error fetching messages:', error);
    }
  };

  // اختيار محادثة
  const selectConversation = (otherUser) => {
    setSelectedUser(otherUser);
    fetchMessages(otherUser.id);
  };

  // إرسال رسالة
  const sendMessage = async (file = null) => {
    if (!newMessage.trim() && !file) return;
    
    try {
      const token = localStorage.getItem('token');
      const formData = new FormData();
      formData.append('receiver_id', selectedUser.id);
      if (newMessage.trim()) {
        formData.append('message', newMessage);
      }
      if (file) {
        formData.append('file', file);
      }
      
      await axios.post(`${API}/chat/messages`, formData, {
        headers: { 
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data'
        }
      });
      
      setNewMessage('');
      fetchMessages(selectedUser.id);
    } catch (error) {
      console.error('Error sending message:', error);
    }
  };

  // تعديل رسالة
  const editMessage = async (messageId) => {
    if (!editText.trim()) return;
    
    try {
      const token = localStorage.getItem('token');
      const formData = new FormData();
      formData.append('new_message', editText);
      
      await axios.put(`${API}/chat/messages/${messageId}`, formData, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      setEditingMessageId(null);
      setEditText('');
      fetchMessages(selectedUser.id);
    } catch (error) {
      alert(error.response?.data?.detail || 'فشل التعديل');
    }
  };

  // جلب جميع المستخدمين
  const fetchAllUsers = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${API}/chat/users`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setAllUsers(response.data);
      setShowNewChatModal(true);
    } catch (error) {
      console.error('Error fetching users:', error);
    }
  };

  // التحقق من إمكانية التعديل (10 دقائق)
  const canEdit = (createdAt) => {
    const msgTime = new Date(createdAt);
    const now = new Date();
    return (now - msgTime) / 1000 <= 600; // 10 دقائق
  };

  return (
    <Layout user={user} onLogout={onLogout}>
      <div className="h-[calc(100vh-80px)] flex">
        {/* Sidebar - قائمة المحادثات */}
        <div className="w-80 bg-white border-r border-gray-200 flex flex-col">
          <div className="p-4 border-b border-gray-200">
            <h2 className="text-xl font-bold text-gray-900">{t('chat.title')}</h2>
            <button
              onClick={fetchAllUsers}
              className="mt-2 w-full bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
            >
              + محادثة جديدة
            </button>
          </div>
          
          <div className="flex-1 overflow-y-auto">
            {conversations.length === 0 ? (
              <div className="p-4 text-center text-gray-500">لا توجد محادثات</div>
            ) : (
              conversations.map((conv) => (
                <div
                  key={conv.id}
                  onClick={() => selectConversation(conv)}
                  className={`p-4 border-b border-gray-100 cursor-pointer hover:bg-gray-50 transition-colors ${
                    selectedUser?.id === conv.id ? 'bg-blue-50' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3 flex-1">
                      <div className="w-12 h-12 rounded-full bg-blue-500 flex items-center justify-center text-white font-bold">
                        {conv.full_name?.charAt(0) || conv.username?.charAt(0)}
                      </div>
                      <div className="flex-1">
                        <h3 className="font-semibold text-gray-900">{conv.full_name || conv.username}</h3>
                        <p className="text-sm text-gray-500 truncate">
                          {conv.last_message?.message || 'صورة/صوت'}
                        </p>
                      </div>
                    </div>
                    {conv.unread_count > 0 && (
                      <span className="bg-blue-600 text-white text-xs font-bold px-2 py-1 rounded-full">
                        {conv.unread_count}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Main Chat Area */}
        <div className="flex-1 flex flex-col bg-gray-50">
          {selectedUser ? (
            <>
              {/* Header */}
              <div className="bg-white border-b border-gray-200 p-4 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-blue-500 flex items-center justify-center text-white font-bold">
                  {selectedUser.full_name?.charAt(0) || selectedUser.username?.charAt(0)}
                </div>
                <div>
                  <h3 className="font-semibold text-gray-900">{selectedUser.full_name || selectedUser.username}</h3>
                  <p className="text-sm text-gray-500">{selectedUser.role}</p>
                </div>
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {messages.map((msg) => {
                  const isMe = msg.sender_id === user.id;
                  return (
                    <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-md ${isMe ? 'bg-blue-600 text-white' : 'bg-white text-gray-900'} rounded-lg p-3 shadow`}>
                        {editingMessageId === msg.id ? (
                          <div>
                            <input
                              type="text"
                              value={editText}
                              onChange={(e) => setEditText(e.target.value)}
                              className="w-full px-2 py-1 border rounded text-gray-900"
                            />
                            <div className="flex gap-2 mt-2">
                              <button onClick={() => editMessage(msg.id)} className="text-xs bg-green-500 text-white px-2 py-1 rounded">حفظ</button>
                              <button onClick={() => setEditingMessageId(null)} className="text-xs bg-gray-500 text-white px-2 py-1 rounded">إلغاء</button>
                            </div>
                          </div>
                        ) : (
                          <>
                            {msg.file_url && (
                              msg.file_type === 'image' ? (
                                <img src={`${BACKEND_URL}${msg.file_url}`} alt="" className="rounded mb-2 max-w-xs" />
                              ) : (
                                <audio controls src={`${BACKEND_URL}${msg.file_url}`} className="mb-2" />
                              )
                            )}
                            {msg.message && <p>{msg.message}</p>}
                            <div className="flex items-center justify-between mt-1">
                              <span className="text-xs opacity-70">
                                {new Date(msg.created_at).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}
                                {msg.is_edited && ' (معدلة)'}
                              </span>
                              {isMe && (
                                <span className="text-xs">
                                  {msg.is_read ? '✓✓' : msg.is_delivered ? '✓' : '⏱'}
                                </span>
                              )}
                            </div>
                            {isMe && canEdit(msg.created_at) && msg.message && (
                              <button
                                onClick={() => {
                                  setEditingMessageId(msg.id);
                                  setEditText(msg.message);
                                }}
                                className="text-xs opacity-70 hover:opacity-100 mt-1"
                              >
                                تعديل
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Input */}
              <div className="bg-white border-t border-gray-200 p-4">
                <div className="flex items-center gap-2">
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={(e) => sendMessage(e.target.files[0])}
                    accept="image/*,audio/*"
                    className="hidden"
                  />
                  <button
                    onClick={() => fileInputRef.current.click()}
                    className="p-2 text-gray-500 hover:text-gray-700 rounded-lg hover:bg-gray-100"
                  >
                    📎
                  </button>
                  <input
                    type="text"
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
                    placeholder={t('chat.typeMessage')}
                    className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    onClick={() => sendMessage()}
                    className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-lg font-medium transition-colors"
                  >
                    {t('chat.send')}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-gray-500">
              {t('chat.selectUser')}
            </div>
          )}
        </div>

        {/* Modal - محادثة جديدة */}
        {showNewChatModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 w-96 max-h-96 overflow-y-auto">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-xl font-bold">اختر مستخدم</h3>
                <button onClick={() => setShowNewChatModal(false)} className="text-gray-500 hover:text-gray-700">✕</button>
              </div>
              <div className="space-y-2">
                {allUsers.map((u) => (
                  <div
                    key={u.id}
                    onClick={() => {
                      setSelectedUser(u);
                      setShowNewChatModal(false);
                      fetchMessages(u.id);
                    }}
                    className="p-3 hover:bg-gray-100 rounded-lg cursor-pointer flex items-center gap-3"
                  >
                    <div className="w-10 h-10 rounded-full bg-blue-500 flex items-center justify-center text-white font-bold">
                      {u.full_name?.charAt(0) || u.username?.charAt(0)}
                    </div>
                    <div className="flex-1">
                      <p className="font-semibold">{u.full_name || u.username}</p>
                      <p className="text-sm text-gray-500">{u.role}</p>
                      {u.shared_projects && u.shared_projects.length > 0 && (
                        <p className="text-xs text-blue-600 mt-1">
                          📁 {u.shared_projects.length === 1 ? u.shared_projects[0].substring(0, 20) : `${u.shared_projects.length} مشاريع مشتركة`}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}

export default Chat;
