import React, { useState, useEffect } from 'react';
import axios from 'axios';
import Layout from '../components/Layout';
import { ALL_PROJECTS } from '../utils/projectGovernoratesMap';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || '';

function Contractors({ user, onLogout }) {
  const [contractors, setContractors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingContractor, setEditingContractor] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    project: ''
  });
  const [filterProject, setFilterProject] = useState('');

  useEffect(() => {
    fetchContractors();
  }, [filterProject]);

  const fetchContractors = async () => {
    try {
      const token = localStorage.getItem('token');
      const url = filterProject 
        ? `${BACKEND_URL}/api/contractors?project=${encodeURIComponent(filterProject)}`
        : `${BACKEND_URL}/api/contractors`;
      
      const response = await axios.get(url, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setContractors(response.data);
      setLoading(false);
    } catch (error) {
      console.error('Error fetching contractors:', error);
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.name || !formData.project) {
      alert('الرجاء إدخال جميع البيانات');
      return;
    }

    try {
      const token = localStorage.getItem('token');
      
      if (editingContractor) {
        // تعديل
        await axios.put(
          `${BACKEND_URL}/api/contractors/${editingContractor.id}`,
          formData,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        alert('تم تحديث المقاول بنجاح');
      } else {
        // إضافة جديد
        await axios.post(
          `${BACKEND_URL}/api/contractors`,
          formData,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        alert('تم إضافة المقاول بنجاح');
      }
      
      setShowModal(false);
      setFormData({ name: '', project: '' });
      setEditingContractor(null);
      fetchContractors();
    } catch (error) {
      console.error('Error saving contractor:', error);
      alert(error.response?.data?.detail || 'حدث خطأ أثناء الحفظ');
    }
  };

  const handleEdit = (contractor) => {
    setEditingContractor(contractor);
    setFormData({
      name: contractor.name,
      project: contractor.project
    });
    setShowModal(true);
  };

  const handleDelete = async (contractorId) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا المقاول؟')) {
      return;
    }

    try {
      const token = localStorage.getItem('token');
      await axios.delete(`${BACKEND_URL}/api/contractors/${contractorId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      alert('تم حذف المقاول بنجاح');
      fetchContractors();
    } catch (error) {
      console.error('Error deleting contractor:', error);
      alert('حدث خطأ أثناء الحذف');
    }
  };

  const handleAddNew = () => {
    setEditingContractor(null);
    setFormData({ name: '', project: '' });
    setShowModal(true);
  };

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '50px' }}>
        <p>جاري التحميل...</p>
      </div>
    );
  }

  return (
    <Layout user={user} onLogout={onLogout}>
      <div style={{ padding: '20px', maxWidth: '1200px', margin: '0 auto' }}>
        <div style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center',
          marginBottom: '20px'
        }}>
          <h1 style={{ fontSize: '28px', fontWeight: 'bold', color: '#1e40af' }}>
            📋 إدارة المقاولين
          </h1>
        <button
          onClick={handleAddNew}
          style={{
            backgroundColor: '#10b981',
            color: 'white',
            padding: '12px 24px',
            borderRadius: '8px',
            border: 'none',
            cursor: 'pointer',
            fontSize: '16px',
            fontWeight: 'bold',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          ➕ إضافة مقاول
        </button>
      </div>

      {/* فلتر المشاريع */}
      <div style={{ marginBottom: '20px' }}>
        <label style={{ marginLeft: '10px', fontWeight: 'bold' }}>فلترة حسب المشروع:</label>
        <select
          value={filterProject}
          onChange={(e) => setFilterProject(e.target.value)}
          style={{
            padding: '10px',
            borderRadius: '8px',
            border: '1px solid #d1d5db',
            minWidth: '300px'
          }}
        >
          <option value="">جميع المشاريع</option>
          {ALL_PROJECTS.map(project => (
            <option key={project} value={project}>{project}</option>
          ))}
        </select>
      </div>

      {/* جدول المقاولين */}
      <div style={{ 
        backgroundColor: 'white', 
        borderRadius: '12px', 
        boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
        overflow: 'hidden'
      }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ backgroundColor: '#f3f4f6' }}>
              <th style={{ padding: '15px', textAlign: 'right', borderBottom: '2px solid #e5e7eb' }}>
                #
              </th>
              <th style={{ padding: '15px', textAlign: 'right', borderBottom: '2px solid #e5e7eb' }}>
                اسم المقاول
              </th>
              <th style={{ padding: '15px', textAlign: 'right', borderBottom: '2px solid #e5e7eb' }}>
                المشروع
              </th>
              <th style={{ padding: '15px', textAlign: 'center', borderBottom: '2px solid #e5e7eb' }}>
                الإجراءات
              </th>
            </tr>
          </thead>
          <tbody>
            {contractors.length === 0 ? (
              <tr>
                <td colSpan="4" style={{ padding: '30px', textAlign: 'center', color: '#6b7280' }}>
                  لا توجد مقاولين مضافين
                </td>
              </tr>
            ) : (
              contractors.map((contractor, index) => (
                <tr key={contractor.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                  <td style={{ padding: '15px', textAlign: 'right' }}>{index + 1}</td>
                  <td style={{ padding: '15px', textAlign: 'right', fontWeight: 'bold' }}>
                    {contractor.name}
                  </td>
                  <td style={{ padding: '15px', textAlign: 'right', color: '#6b7280' }}>
                    {contractor.project}
                  </td>
                  <td style={{ padding: '15px', textAlign: 'center' }}>
                    <button
                      onClick={() => handleEdit(contractor)}
                      style={{
                        backgroundColor: '#3b82f6',
                        color: 'white',
                        padding: '8px 16px',
                        borderRadius: '6px',
                        border: 'none',
                        cursor: 'pointer',
                        marginLeft: '8px'
                      }}
                    >
                      ✏️ تعديل
                    </button>
                    <button
                      onClick={() => handleDelete(contractor.id)}
                      style={{
                        backgroundColor: '#ef4444',
                        color: 'white',
                        padding: '8px 16px',
                        borderRadius: '6px',
                        border: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      🗑️ حذف
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal للإضافة/التعديل */}
      {showModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <div style={{
            backgroundColor: 'white',
            borderRadius: '12px',
            padding: '30px',
            width: '500px',
            maxWidth: '90%'
          }}>
            <h2 style={{ marginBottom: '20px', fontSize: '24px', fontWeight: 'bold' }}>
              {editingContractor ? '✏️ تعديل المقاول' : '➕ إضافة مقاول جديد'}
            </h2>
            
            <form onSubmit={handleSubmit}>
              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold' }}>
                  اسم المقاول *
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="أدخل اسم المقاول"
                  required
                  style={{
                    width: '100%',
                    padding: '12px',
                    borderRadius: '8px',
                    border: '1px solid #d1d5db',
                    fontSize: '16px'
                  }}
                />
              </div>

              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold' }}>
                  المشروع *
                </label>
                <select
                  value={formData.project}
                  onChange={(e) => setFormData({ ...formData, project: e.target.value })}
                  required
                  style={{
                    width: '100%',
                    padding: '12px',
                    borderRadius: '8px',
                    border: '1px solid #d1d5db',
                    fontSize: '16px'
                  }}
                >
                  <option value="">اختر المشروع</option>
                  {ALL_PROJECTS.map(project => (
                    <option key={project} value={project}>{project}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    setEditingContractor(null);
                    setFormData({ name: '', project: '' });
                  }}
                  style={{
                    backgroundColor: '#6b7280',
                    color: 'white',
                    padding: '12px 24px',
                    borderRadius: '8px',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '16px'
                  }}
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  style={{
                    backgroundColor: '#10b981',
                    color: 'white',
                    padding: '12px 24px',
                    borderRadius: '8px',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '16px',
                    fontWeight: 'bold'
                  }}
                >
                  {editingContractor ? 'تحديث' : 'إضافة'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      </div>
    </Layout>
  );
}

export default Contractors;
