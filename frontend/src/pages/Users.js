import React, { useState, useEffect } from 'react';
import axios from 'axios';
import Layout from '../components/Layout';
import { PROJECT_GOVERNORATES, getGovernoratesByProjects } from '../utils/projectGovernoratesMap';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

function Users({ user, onLogout }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddUser, setShowAddUser] = useState(false);
  const [showEditUser, setShowEditUser] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [formData, setFormData] = useState({ username: '', full_name: '', title: '', password: '', role: 'user' });
  const [selectedGovernorates, setSelectedGovernorates] = useState([]);
  const [selectedProjects, setSelectedProjects] = useState([]);
  
  // إدارة المشاريع
  const [availableProjects, setAvailableProjects] = useState([
    'مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط',
    'مشروع إصلاح أعمال المحافظات الشمالية - القطاع الأوسط',
    'مشروع إصلاح أعمال المحافظات الجنوبية - القطاع الأوسط'
  ]);
  const [showProjectManager, setShowProjectManager] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [editingProjectIndex, setEditingProjectIndex] = useState(null);
  const [editingProjectName, setEditingProjectName] = useState('');
  
  // المحافظات المتاحة حسب المشاريع المحددة
  const availableGovernorates = getGovernoratesByProjects(selectedProjects);

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      const response = await axios.get(`${API}/users`);
      setUsers(response.data);
    } catch (error) {
      console.error('Failed to fetch users:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleActive = async (userId) => {
    try {
      await axios.put(`${API}/users/${userId}/toggle-active`);
      fetchUsers();
    } catch (error) {
      console.error('Failed to toggle user status:', error);
      alert('حدث خطأ في تغيير حالة المستخدم');
    }
  };

  const handleDeleteUser = async (userId) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا المستخدم؟')) return;
    try {
      await axios.delete(`${API}/users/${userId}`);
      fetchUsers();
    } catch (error) {
      console.error('Failed to delete user:', error);
      alert('حدث خطأ في حذف المستخدم');
    }
  };

  const handleDeleteAllUsers = async () => {
    if (!window.confirm('⚠️ تحذير: هل أنت متأكد من حذف جميع المستخدمين؟ هذا الإجراء لا يمكن التراجع عنه!')) return;
    try {
      const response = await axios.delete(`${API}/users/bulk/delete-all`);
      alert(response.data.message);
      fetchUsers();
    } catch (error) {
      console.error('Failed to delete all users:', error);
      alert(error.response?.data?.detail || 'حدث خطأ في حذف المستخدمين');
    }
  };


  const handleAddUser = async (e) => {
    e.preventDefault();
    try {
      const userData = { ...formData, governorates: selectedGovernorates, projects: selectedProjects };
      await axios.post(`${API}/auth/register`, userData);
      setShowAddUser(false);
      setFormData({ username: '', full_name: '', title: '', password: '', role: 'user' });
      setSelectedGovernorates([]);
      setSelectedProjects([]);
      fetchUsers();
    } catch (error) {
      console.error('Failed to add user:', error);
      alert(error.response?.data?.detail || 'حدث خطأ في إضافة المستخدم');
    }
  };
  
  const handleEditUser = async (e) => {
    e.preventDefault();
    try {
      const updateData = {
        username: formData.username,
        full_name: formData.full_name,
        title: formData.title
      };
      
      // إضافة الباسورد فقط إذا تم إدخاله
      if (formData.password && formData.password.trim()) {
        updateData.password = formData.password;
      }
      
      await axios.put(`${API}/users/${editingUser.id}`, updateData);
      setShowEditUser(false);
      setEditingUser(null);
      setFormData({ username: '', full_name: '', title: '', password: '', role: 'user' });
      fetchUsers();
      alert('تم تحديث المستخدم بنجاح');
    } catch (error) {
      console.error('Failed to update user:', error);
      alert(error.response?.data?.detail || 'حدث خطأ في تحديث المستخدم');
    }
  };
  
  const openEditModal = (user) => {
    setEditingUser(user);
    setFormData({
      username: user.username,
      full_name: user.full_name,
      title: user.title || '',
      password: '',
      role: user.role
    });
    setShowEditUser(true);
  };
  
  const toggleGovernorate = (gov) => {
    if (selectedGovernorates.includes(gov)) {
      setSelectedGovernorates(selectedGovernorates.filter(g => g !== gov));
    } else {
      setSelectedGovernorates([...selectedGovernorates, gov]);
    }
  };
  
  const toggleProject = (project) => {
    if (selectedProjects.includes(project)) {
      setSelectedProjects(selectedProjects.filter(p => p !== project));
    } else {
      setSelectedProjects([...selectedProjects, project]);
    }
  };
  
  // إضافة مشروع جديد
  const handleAddProject = () => {
    if (newProjectName.trim() && !availableProjects.includes(newProjectName.trim())) {
      setAvailableProjects([...availableProjects, newProjectName.trim()]);
      setNewProjectName('');
      alert('✅ تم إضافة المشروع بنجاح');
    } else if (availableProjects.includes(newProjectName.trim())) {
      alert('⚠️ المشروع موجود مسبقاً');
    } else {
      alert('⚠️ الرجاء إدخال اسم المشروع');
    }
  };
  
  // حذف مشروع
  const handleDeleteProject = (index) => {
    const projectToDelete = availableProjects[index];
    if (window.confirm(`هل أنت متأكد من حذف المشروع "${projectToDelete}"؟`)) {
      const newProjects = availableProjects.filter((_, i) => i !== index);
      setAvailableProjects(newProjects);
      // إزالة المشروع من المستخدمين المحددين إذا كان محدداً
      setSelectedProjects(selectedProjects.filter(p => p !== projectToDelete));
      alert('✅ تم حذف المشروع بنجاح');
    }
  };
  
  // بدء تعديل اسم مشروع
  const startEditingProject = (index) => {
    setEditingProjectIndex(index);
    setEditingProjectName(availableProjects[index]);
  };
  
  // حفظ تعديل اسم مشروع
  const handleSaveProjectEdit = () => {
    if (editingProjectName.trim() && editingProjectIndex !== null) {
      const oldName = availableProjects[editingProjectIndex];
      const newProjects = [...availableProjects];
      newProjects[editingProjectIndex] = editingProjectName.trim();
      setAvailableProjects(newProjects);
      
      // تحديث المشاريع المحددة إذا كان المشروع القديم محدداً
      if (selectedProjects.includes(oldName)) {
        setSelectedProjects(selectedProjects.map(p => p === oldName ? editingProjectName.trim() : p));
      }
      
      setEditingProjectIndex(null);
      setEditingProjectName('');
      alert('✅ تم تعديل اسم المشروع بنجاح');
    }
  };
  
  // إلغاء تعديل اسم مشروع
  const cancelEditingProject = () => {
    setEditingProjectIndex(null);
    setEditingProjectName('');
  };

  return (
    <Layout user={user} onLogout={onLogout}>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <h2 className="text-3xl font-bold text-gray-900">إدارة المستخدمين</h2>
          <div className="flex gap-3">
            {/* زر إدارة المشاريع - للمسؤول فقط */}
            {user.role === 'admin' && (
              <button 
                onClick={() => setShowProjectManager(!showProjectManager)} 
                className="bg-green-600 hover:bg-green-700 text-white px-6 py-3 rounded-lg font-medium transition-colors"
              >
                ⚙️ إدارة المشاريع
              </button>
            )}
            {/* زر إضافة مستخدم - للمسؤول والمستوى الأول فقط */}
            {user.can_create_subusers && (
              <button onClick={() => setShowAddUser(true)} className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-lg font-medium transition-colors">
                + إضافة مستخدم
              </button>
            )}
            {user.role === 'admin' && users.length > 1 && (
              <button onClick={handleDeleteAllUsers} className="bg-red-600 hover:bg-red-700 text-white px-6 py-3 rounded-lg font-medium transition-colors">
                🗑️ حذف جميع المستخدمين
              </button>
            )}
          </div>
        </div>
        
        {/* قسم إدارة المشاريع */}
        {showProjectManager && user.role === 'admin' && (
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-xl font-bold text-gray-900 mb-4">⚙️ إدارة المشاريع</h3>
            
            {/* إضافة مشروع جديد */}
            <div className="mb-6 p-4 bg-blue-50 rounded-lg">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                إضافة مشروع جديد
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="اسم المشروع الجديد"
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleAddProject()}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={handleAddProject}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-lg font-medium transition-colors"
                >
                  ➕ إضافة
                </button>
              </div>
            </div>
            
            {/* قائمة المشاريع الحالية */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-3">
                المشاريع الحالية ({availableProjects.length})
              </label>
              <div className="space-y-2">
                {availableProjects.map((project, index) => (
                  <div key={index} className="flex items-center gap-2 p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors">
                    {editingProjectIndex === index ? (
                      <>
                        <input
                          type="text"
                          value={editingProjectName}
                          onChange={(e) => setEditingProjectName(e.target.value)}
                          onKeyPress={(e) => e.key === 'Enter' && handleSaveProjectEdit()}
                          className="flex-1 px-3 py-1 border border-blue-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                          autoFocus
                        />
                        <button
                          onClick={handleSaveProjectEdit}
                          className="bg-green-600 hover:bg-green-700 text-white px-3 py-1 rounded text-sm transition-colors"
                        >
                          ✓ حفظ
                        </button>
                        <button
                          onClick={cancelEditingProject}
                          className="bg-gray-500 hover:bg-gray-600 text-white px-3 py-1 rounded text-sm transition-colors"
                        >
                          ✕ إلغاء
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="flex-1 text-gray-800">{project}</span>
                        <button
                          onClick={() => startEditingProject(index)}
                          className="bg-blue-500 hover:bg-blue-600 text-white px-3 py-1 rounded text-sm transition-colors"
                        >
                          ✏️ تعديل
                        </button>
                        <button
                          onClick={() => handleDeleteProject(index)}
                          className="bg-red-500 hover:bg-red-600 text-white px-3 py-1 rounded text-sm transition-colors"
                        >
                          🗑️ حذف
                        </button>
                      </>
                    )}
                  </div>
                ))}
                {availableProjects.length === 0 && (
                  <div className="text-center text-gray-500 py-4">
                    لا توجد مشاريع. قم بإضافة مشروع جديد أعلاه.
                  </div>
                )}
              </div>
            </div>
            
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setShowProjectManager(false)}
                className="bg-gray-600 hover:bg-gray-700 text-white px-6 py-2 rounded-lg font-medium transition-colors"
              >
                إغلاق
              </button>
            </div>
          </div>
        )}
        
        {showAddUser && (
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-xl font-bold text-gray-900 mb-4">إضافة مستخدم جديد</h3>
            <form onSubmit={handleAddUser} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <input 
                  type="text" 
                  placeholder="اسم المستخدم" 
                  required 
                  value={formData.username} 
                  onChange={(e) => setFormData({...formData, username: e.target.value})} 
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" 
                />
                <input 
                  type="text" 
                  placeholder="الاسم الكامل" 
                  required 
                  value={formData.full_name} 
                  onChange={(e) => setFormData({...formData, full_name: e.target.value})} 
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" 
                />
                <input 
                  type="text" 
                  placeholder="اللقب (مثال: المهندس /)" 
                  value={formData.title} 
                  onChange={(e) => setFormData({...formData, title: e.target.value})} 
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" 
                />
                <input 
                  type="password" 
                  placeholder="كلمة المرور" 
                  required 
                  value={formData.password} 
                  onChange={(e) => setFormData({...formData, password: e.target.value})} 
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" 
                />
                <select 
                  value={formData.role} 
                  onChange={(e) => setFormData({...formData, role: e.target.value})} 
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="user">مستخدم</option>
                  <option value="admin">مسؤول</option>
                </select>
              </div>
              
              <div className="border-t pt-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  المشاريع المخصصة (اترك فارغاً للمسؤولين للوصول لكل المشاريع)
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {availableProjects.map(project => (
                    <label key={project} className="flex items-center space-x-2 space-x-reverse cursor-pointer p-2 hover:bg-gray-50 rounded">
                      <input
                        type="checkbox"
                        checked={selectedProjects.includes(project)}
                        onChange={() => toggleProject(project)}
                        className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                      />
                      <span className="text-sm text-gray-700">{project}</span>
                    </label>
                  ))}
                </div>
                {selectedProjects.length > 0 && (
                  <div className="mt-2 text-sm text-blue-600">
                    المشاريع المحددة: {selectedProjects.length}
                  </div>
                )}
              </div>
              
              <div className="border-t pt-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  المحافظات المصرح بها (اترك فارغاً للمسؤولين للوصول لكل المحافظات)
                </label>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                  {availableGovernorates.map(gov => (
                    <label key={gov} className="flex items-center space-x-2 space-x-reverse cursor-pointer p-2 hover:bg-gray-50 rounded">
                      <input
                        type="checkbox"
                        checked={selectedGovernorates.includes(gov)}
                        onChange={() => toggleGovernorate(gov)}
                        className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                      />
                      <span className="text-sm text-gray-700">{gov}</span>
                    </label>
                  ))}
                </div>
                {selectedGovernorates.length > 0 && (
                  <div className="mt-2 text-sm text-blue-600">
                    المحافظات المحددة: {selectedGovernorates.join(', ')}
                  </div>
                )}
                
                {/* إضافة محافظة يدوياً */}
                <div className="mt-3 p-3 bg-gray-50 rounded-lg">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    إضافة محافظة يدوياً (إذا لم تكن في القائمة)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="اسم المحافظة"
                      id="newGovernorate"
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const input = document.getElementById('newGovernorate');
                        const newGov = input.value.trim();
                        if (newGov && !selectedGovernorates.includes(newGov)) {
                          setSelectedGovernorates([...selectedGovernorates, newGov]);
                          input.value = '';
                        }
                      }}
                      className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg font-medium transition-colors"
                    >
                      ➕ إضافة
                    </button>
                  </div>
                </div>
              </div>
              
              <div className="flex gap-2">
                <button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-lg font-medium transition-colors">
                  حفظ
                </button>
                <button 
                  type="button" 
                  onClick={() => { setShowAddUser(false); setSelectedGovernorates([]); setSelectedProjects([]); }} 
                  className="bg-gray-500 hover:bg-gray-600 text-white px-6 py-2 rounded-lg font-medium transition-colors"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        )}
        
        {/* Edit User Modal */}
        {showEditUser && (
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-xl font-bold text-gray-900 mb-4">تعديل معلومات المستخدم</h3>
            <form onSubmit={handleEditUser} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <input 
                  type="text" 
                  placeholder="اسم المستخدم" 
                  required 
                  value={formData.username} 
                  onChange={(e) => setFormData({...formData, username: e.target.value})} 
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" 
                />
                <input 
                  type="text" 
                  placeholder="الاسم الكامل" 
                  required 
                  value={formData.full_name} 
                  onChange={(e) => setFormData({...formData, full_name: e.target.value})} 
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" 
                />
                <input 
                  type="text" 
                  placeholder="اللقب (مثال: المهندس /)" 
                  value={formData.title} 
                  onChange={(e) => setFormData({...formData, title: e.target.value})} 
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" 
                />
                <input 
                  type="password" 
                  placeholder="كلمة المرور الجديدة (اختياري)" 
                  value={formData.password} 
                  onChange={(e) => setFormData({...formData, password: e.target.value})} 
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" 
                />
              </div>
              
              <p className="text-sm text-gray-600">💡 اترك حقل كلمة المرور فارغاً إذا كنت لا تريد تغييرها</p>
              
              <div className="flex gap-2">
                <button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-lg font-medium transition-colors">
                  حفظ التعديلات
                </button>
                <button 
                  type="button" 
                  onClick={() => { 
                    setShowEditUser(false); 
                    setEditingUser(null);
                    setFormData({ username: '', full_name: '', title: '', password: '', role: 'user' });
                  }} 
                  className="bg-gray-500 hover:bg-gray-600 text-white px-6 py-2 rounded-lg font-medium transition-colors"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        )}
        
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">اسم المستخدم</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">الاسم الكامل</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">اللقب</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">الدور</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">المشاريع</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">المحافظات</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">الحالة</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">إجراءات</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {loading ? (
                  <tr><td colSpan="8" className="px-6 py-4 text-center text-gray-500">جاري التحميل...</td></tr>
                ) : (
                  users.map(u => (
                    <tr key={u.id}>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-blue-600">{u.username}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        <span className="flex items-center gap-2">
                          {u.title && (
                            <span className="text-xl">
                              {u.title.includes('مهندس') || u.title.includes('المهندس') ? '👨‍💼' : 
                               u.title.includes('دكتور') || u.title.includes('الدكتور') ? '👨‍⚕️' :
                               u.title.includes('أستاذ') || u.title.includes('الأستاذ') ? '👨‍🏫' :
                               u.title.includes('مدير') || u.title.includes('المدير') ? '👔' :
                               '👤'}
                            </span>
                          )}
                          <span>{u.full_name}</span>
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                        {u.title || '-'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <span className={`px-2 py-1 text-xs font-semibold rounded-full ${u.role === 'admin' ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'}`}>
                          {u.role === 'admin' ? 'مسؤول' : 'مستخدم'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-900">
                        {u.projects && u.projects.length > 0 ? (
                          <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded">
                            {u.projects.length} مشروع
                          </span>
                        ) : (
                          <span className="text-xs text-gray-500">كل المشاريع</span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-900">
                        {u.governorates && u.governorates.length > 0 ? (
                          <span className="text-xs bg-green-100 text-green-800 px-2 py-1 rounded">
                            {u.governorates.join(', ')}
                          </span>
                        ) : (
                          <span className="text-xs text-gray-500">كل المحافظات</span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <span className={`px-2 py-1 text-xs font-semibold rounded-full ${u.is_active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                          {u.is_active ? 'نشط' : 'موقف'}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2 space-x-reverse">
                        <button onClick={() => openEditModal(u)} className="text-green-600 hover:text-green-900 ml-2 font-semibold">
                          ✏️ تعديل
                        </button>
                        <button onClick={() => handleToggleActive(u.id)} className="text-blue-600 hover:text-blue-900 ml-2">
                          {u.is_active ? 'تعطيل' : 'تفعيل'}
                        </button>
                        {/* إظهار زر الحذف فقط للـ Admin و Level 2 (can_create_subusers = true) */}
                        {(user.role === 'admin' || user.can_create_subusers) && (
                          <button onClick={() => handleDeleteUser(u.id)} className="text-red-600 hover:text-red-900">
                            حذف
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Layout>
  );
}

export default Users;
